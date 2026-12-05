'use strict';

const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const test = require('node:test');
const { github, publish, publishCandidate, validateInputs, verifyBuilds, verifyDispatch, verifyRelease } =
  require('../../scripts/publish-agent-skills.js');

const repository = 'universal-ai-film/universal-ai-film-director';
const web = 'https://github.com/' + repository;
const tag = 'v2.8.0';
const pin = require('../../scripts/agent-skills-release-evidence.json')[tag];
const input = { tag, source: pin.sourceSha, digest: pin.sha256 };
const candidate = Buffer.from('mock qualified archive');
const digest = createHash('sha256').update(candidate).digest('hex');
const asset = { id: 17, name: 'universal-ai-film-director-skills.zip', state: 'uploaded',
  size: candidate.length, browser_download_url: web + '/releases/download/' + tag + '/universal-ai-film-director-skills.zip',
  created_at: '2026-12-05T00:00:00Z' };

function fixture() {
  const identity = { releaseId: 31, tagObjectSha: input.source };
  const manifest = { compressedBytes: candidate.length, publicationStatus: 'not-started',
    downloadVerificationStatus: 'NOT_RUN' };
  const state = {
    release: { id: 31, tag_name: tag, draft: false, prerelease: false, immutable: false,
      html_url: web + '/releases/tag/' + tag, published_at: '2026-11-30T00:00:00Z' },
    ref: { ref: 'refs/tags/' + tag, object: { type: 'commit', sha: input.source } },
    assets: [],
    uploaded: 0,
    downloaded: 0,
  };
  const api = {
    async json(path) {
      if (path === '/releases/tags/' + tag) {
        assert(state.release, 'Missing release (HTTP 404)');
        return state.release;
      }
      if (path === '/git/ref/tags/' + tag) return state.ref;
      if (path === '/git/tags/' + state.annotation?.sha) return state.annotation;
      if (path === '/releases/31/assets?per_page=100&page=1') return state.assets;
      assert.fail('Unexpected endpoint ' + path);
    },
    async verifyRepository() {},
    async upload(id, bytes) {
      assert.equal(id, 31);
      assert.deepEqual(bytes, candidate);
      state.uploaded++;
      state.assets = [asset];
    },
    async download(id, size) {
      assert.equal(id, asset.id);
      assert.equal(size, asset.size);
      state.downloaded++;
      return candidate;
    },
  };
  return { api, identity, manifest, state, run: () => publish(api, { ...input, digest }, identity, candidate, manifest) };
}

test('dispatch inputs require exact reviewed tag, revision and digest', () => {
  assert.equal(validateInputs(input), pin);
  for (const [changes, error] of [
    [{ tag: 'main' }, /stable version tag/],
    [{ tag: 'v2.8.0\n' }, /stable version tag/],
    [{ source: 'abc' }, /full lowercase Git commit/],
    [{ source: 'a'.repeat(40) }, /No reviewed Agent package evidence/],
    [{ digest: 'abc' }, /full lowercase ZIP SHA-256/],
    [{ digest: 'a'.repeat(64) }, /differs from reviewed/],
  ]) assert.throws(() => validateInputs({ ...input, ...changes }), error);
});

test('authorization requires a manual canonical-main dispatch and an enabled environment', () => {
  const env = { GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_REF: 'refs/heads/main', GITHUB_REPOSITORY: repository };
  assert.doesNotThrow(() => verifyDispatch(env, false));
  assert.throws(() => verifyDispatch(env, true), /authorization is unavailable/);
  const approved = { ...env, RELEASE_ENVIRONMENT_AUTHORIZED: 'enabled' };
  assert.doesNotThrow(() => verifyDispatch(approved, true));
  for (const overrides of [{ GITHUB_EVENT_NAME: 'pull_request' }, { GITHUB_EVENT_NAME: 'push' },
    { GITHUB_REF: 'refs/heads/feature' }, { GITHUB_REPOSITORY: 'fork/director' }]) {
    assert.throws(() => verifyDispatch({ ...approved, ...overrides }, true), /manual dispatch/);
  }
});

test('resolves lightweight and annotated release tags to the same exact commit', async () => {
  const { api, identity, state } = fixture();
  assert.deepEqual((await verifyRelease(api, input)).identity, identity);
  const sha = 'a'.repeat(40);
  state.annotation = { sha, object: state.ref.object };
  state.ref.object = { type: 'tag', sha };
  assert.deepEqual((await verifyRelease(api, input)).identity, { releaseId: 31, tagObjectSha: sha });
  await assert.rejects(verifyRelease(api, input, identity), /identity changed/);
  state.annotation.object = state.ref.object;
  await assert.rejects(verifyRelease(api, input), /Invalid annotated tag chain/);
});

test('rejects missing release, wrong commit, ambiguous ref and unsupported release states', async () => {
  const { api, state } = fixture();
  const release = state.release;
  state.release = null;
  await assert.rejects(verifyRelease(api, input), /Missing release/);
  for (const change of [{ draft: true }, { prerelease: true }, { immutable: undefined }]) {
    state.release = { ...release, ...change };
    await assert.rejects(verifyRelease(api, input), /published stable Director release/);
  }
  state.release = release;
  state.ref.object.sha = 'b'.repeat(40);
  await assert.rejects(verifyRelease(api, input), /different source commit/);
  state.ref.ref = 'refs/heads/main';
  await assert.rejects(verifyRelease(api, input), /Ambiguous/);
});

test('candidates must reproduce byte-for-byte and match the approved archive digest and size', () => {
  const metadata = { zipBytes: candidate.length };
  verifyBuilds(candidate, Buffer.from(candidate), { digest }, metadata);
  assert.throws(() => verifyBuilds(candidate, Buffer.from('different'), { digest }, metadata), /builds differ/);
  assert.throws(() => verifyBuilds(candidate, candidate, input, metadata), /SHA-256 differs/);
  assert.throws(() => verifyBuilds(candidate, candidate, { digest }, { zipBytes: 1 }), /byte size differs/);
});

test('publication rejects changed, short and oversized candidate snapshots before release access', async t => {
  const dir = fs.mkdtempSync(join(tmpdir(), 'director-candidate-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const archive = join(dir, 'candidate.zip');
  const { api, identity, manifest } = fixture();
  api.json = async () => assert.fail('Invalid candidate reached the release API');
  const reads = t.mock.method(fs, 'readSync');
  for (const [bytes, error] of [
    [Buffer.alloc(candidate.length), /SHA-256 differs/],
    [candidate.subarray(1), /byte size differs/],
    [Buffer.alloc(candidate.length * 100), /byte size differs/],
  ]) {
    fs.writeFileSync(archive, bytes);
    reads.mock.resetCalls();
    await assert.rejects(publishCandidate(api, { ...input, digest }, identity, archive, manifest), error);
    assert.equal(reads.mock.calls.reduce((total, call) => total + call.result, 0),
      Math.min(bytes.length, candidate.length + 1));
  }
});

test('publication uploads the verified snapshot even if its path is replaced after verification', async t => {
  const dir = fs.mkdtempSync(join(tmpdir(), 'director-candidate-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const archive = join(dir, 'candidate.zip');
  fs.writeFileSync(archive, candidate);
  const { api, identity, manifest, state } = fixture();
  const readSync = fs.readSync;
  const reads = t.mock.method(fs, 'readSync',
    (fd, buffer, offset, length, position) => readSync(fd, buffer, offset, Math.min(length, 4), position));
  const opens = t.mock.method(fs, 'openSync');
  const upload = api.upload;
  let readsAtVerification;
  api.verifyRepository = async () => {
    readsAtVerification = reads.mock.callCount();
    assert(readsAtVerification > 1, 'Expected partial reads before publication');
    fs.unlinkSync(archive);
    fs.writeFileSync(archive, Buffer.alloc(candidate.length));
  };
  api.upload = async (id, bytes) => {
    assert.equal(reads.mock.callCount(), readsAtVerification);
    assert.equal(bytes.buffer, reads.mock.calls[0].arguments[1].buffer);
    assert.equal(bytes.byteOffset, reads.mock.calls[0].arguments[1].byteOffset);
    await upload(id, bytes);
  };
  await publishCandidate(api, { ...input, digest }, identity, archive, manifest);
  assert.equal(reads.mock.callCount(), readsAtVerification);
  assert.deepEqual(opens.mock.calls.filter(call => call.arguments[0] === archive)
    .map(call => call.arguments[1]), ['r', 'w']);
  assert.equal(state.uploaded, 1);
  assert.equal(manifest.downloadVerificationStatus, 'PASS');
});

test('a matching existing asset succeeds without writing even on an immutable release', async () => {
  const { manifest, run, state } = fixture();
  state.release.immutable = true;
  state.assets = [asset];
  await run();
  assert.equal(state.uploaded, 0);
  assert.equal(state.downloaded, 1);
  assert.equal(manifest.publicationStatus, 'already-published');
  assert.equal(manifest.downloadVerificationStatus, 'PASS');
});

test('conflicting or incomplete existing assets are preserved', async () => {
  const { api, manifest, run, state } = fixture();
  state.assets = [{ ...asset, state: 'starter' }];
  await assert.rejects(run(), /metadata is incomplete/);
  state.assets = [{ ...asset, size: 2 }];
  await assert.rejects(run(), /conflicts with the approved ZIP size/);
  state.assets = [asset];
  api.download = async () => Buffer.alloc(asset.size);
  await assert.rejects(run(), /SHA-256 differs/);
  assert.equal(state.uploaded, 0);
  assert.equal(manifest.downloadVerificationStatus, 'FAIL');
});

test('immutable release and changed identity prevent upload', async () => {
  const { api, run, state } = fixture();
  state.release.immutable = true;
  await assert.rejects(run(), /immutable/);
  state.release.immutable = false;
  api.verifyRepository = async () => { state.release.id++; };
  await assert.rejects(run(), /identity changed/);
  assert.equal(state.uploaded, 0);
});

function githubFixture(t, metadata, uploadStatus = 201) {
  const { api, identity, manifest, state } = fixture();
  const token = 'mock-actions-token';
  const repoPath = '/repos/' + repository;
  const fetch = t.mock.method(globalThis, 'fetch', async (url, options) => {
    const { origin, pathname, search, searchParams } = new URL(url);
    assert.equal(options.headers.authorization, 'Bearer ' + token);
    if (origin === 'https://uploads.github.com') {
      assert.equal(options.method, 'POST');
      assert.equal(pathname, repoPath + '/releases/31/assets');
      assert.equal(searchParams.get('name'), asset.name);
      assert.deepEqual(options.body, candidate);
      if (uploadStatus !== 201) {
        return new Response('Untrusted response body containing ' + token, { status: uploadStatus });
      }
      await api.upload(31, options.body);
      return Response.json(asset, { status: uploadStatus });
    }
    assert.equal(origin, 'https://api.github.com');
    assert.equal(options.method, undefined);
    assert(pathname.startsWith(repoPath));
    const path = pathname.slice(repoPath.length);
    if (path === '') return Response.json(metadata);
    if (path === '/releases/assets/' + asset.id) {
      assert.equal(options.headers.accept, 'application/octet-stream');
      return new Response(await api.download(asset.id, asset.size));
    }
    return Response.json(await api.json(path + search));
  });
  return { manifest, state,
    uploadAttempts: () => fetch.mock.calls.filter(call => call.arguments[1].method === 'POST').length,
    run: () => publish(github(token), { ...input, digest }, identity, candidate, manifest) };
}

const activeRepository = { full_name: repository, archived: false, disabled: false };

test('publication succeeds with false or missing repository push permissions', async t => {
  for (const [label, metadata] of [
    ['push is false', { permissions: { push: false } }],
    ['permissions are absent', {}],
  ]) {
    await t.test(label, async t => {
      const { manifest, run, state, uploadAttempts } = githubFixture(t, { ...activeRepository, ...metadata });
      await run();
      assert.equal(uploadAttempts(), 1);
      assert.equal(state.downloaded, 1);
      assert.equal(manifest.publicationStatus, 'published');
      assert.equal(manifest.downloadVerificationStatus, 'PASS');
    });
  }
});

test('noncanonical, archived and disabled repositories prevent upload', async t => {
  for (const [label, metadata] of [
    ['noncanonical', { full_name: 'fork/director' }],
    ['archived', { archived: true }],
    ['disabled', { disabled: true }],
  ]) {
    await t.test(label, async t => {
      const { run, uploadAttempts } = githubFixture(t, { ...activeRepository, ...metadata });
      await assert.rejects(run(), /Expected the canonical Director repository to be active/);
      assert.equal(uploadAttempts(), 0);
    });
  }
});

test('release upload HTTP errors fail safely without exposing credentials', async t => {
  for (const status of [401, 403, 404, 422]) {
    await t.test('HTTP ' + status, async t => {
      const { manifest, run, state, uploadAttempts } = githubFixture(t, activeRepository, status);
      const message = 'Release asset upload failed (HTTP ' + status + ')';
      await assert.rejects(run(), { message: 'Official asset is absent after the upload attempt. '
        + 'Rerun after checking the release. ' + message });
      assert.equal(manifest.uploadError, message);
      assert.equal(manifest.publicationStatus, 'upload-outcome-uncertain');
      assert.equal(manifest.downloadVerificationStatus, 'NOT_RUN');
      assert.equal(uploadAttempts(), 1);
      assert.equal(state.downloaded, 0);
      assert.deepEqual(state.assets, []);
    });
  }
});

test('an upload timeout is reconciled against authoritative assets without a second write', async () => {
  const { api, manifest, run, state } = fixture();
  const upload = api.upload;
  api.upload = async () => { throw Error('timeout before commit'); };
  await assert.rejects(run(), /absent after the upload attempt.*timeout/);
  assert.equal(manifest.publicationStatus, 'upload-outcome-uncertain');
  api.upload = async (...args) => {
    await upload(...args);
    throw Error('timeout after commit');
  };
  await run();
  assert.equal(manifest.publicationStatus, 'verified-after-upload-error');
  assert.equal(state.uploaded, 1);
  await run();
  assert.equal(manifest.publicationStatus, 'already-published');
  assert.equal(state.uploaded, 1);
});

test('download or metadata verification failure after upload is recoverable on rerun', async () => {
  const { api, manifest, run, state } = fixture();
  const download = api.download;
  api.download = async () => { throw Error('connection interrupted'); };
  await assert.rejects(run(), /connection interrupted/);
  assert.equal(manifest.publicationStatus, 'uploaded-unverified');
  assert.equal(manifest.downloadVerificationStatus, 'FAIL');
  api.download = async (...args) => {
    state.assets = [{ ...asset, id: 18 }];
    return download(...args);
  };
  await assert.rejects(run(), /identity changed during download/);
  state.assets = [asset];
  api.download = download;
  await run();
  assert.equal(manifest.downloadVerificationStatus, 'PASS');
  assert.equal(state.uploaded, 1);
});

test('a concurrent writer winning the same-name upload race is reconciled without replacement', async () => {
  const { api, manifest, run, state } = fixture();
  const upload = api.upload;
  api.upload = async (...args) => {
    if (state.assets.length) throw Error('duplicate asset (HTTP 422)');
    await upload(...args);
  };
  const otherManifest = { compressedBytes: candidate.length };
  await Promise.all([run(), publish(api, { ...input, digest },
    { releaseId: 31, tagObjectSha: input.source }, candidate, otherManifest)]);
  assert.equal(state.uploaded, 1);
  assert.equal(manifest.downloadVerificationStatus, 'PASS');
  assert.equal(otherManifest.downloadVerificationStatus, 'PASS');
});

test('workflow isolates write permission and serializes attempts for the same tag', () => {
  const workflow = fs.readFileSync(join(__dirname, '../../.github/workflows/publish-agent-skills.yml'), 'utf8');
  assert.match(workflow, /^on:\r?\n  workflow_dispatch:/m);
  assert.doesNotMatch(workflow, /^  (?:push|pull_request(?:_target)?|schedule|workflow_call):/m);
  assert.match(workflow, /group: publish-agent-skills-.*inputs\.release_tag.*\r?\n  cancel-in-progress: false/);
  const [qualification, publication] = workflow.split(/^  publish:/m);
  assert.match(qualification, /contents: read/);
  assert.doesNotMatch(qualification, /contents: write/);
  assert.match(publication, /needs: qualify/);
  assert.match(publication, /environment: agent-skills-publication/);
  assert.match(publication, /contents: write/);
  assert.match(publication, /artifact-ids: .*needs\.qualify\.outputs\.artifact-id/);
  assert.doesNotMatch(publication, /^\s+(?:run|ref): .*SOURCE_SHA/m);
  for (const action of workflow.matchAll(/uses: (\S+)/g)) assert.match(action[1], /@[a-f0-9]{40}$/);
});
