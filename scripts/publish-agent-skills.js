'use strict';

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const { join } = require('node:path');
const evidence = require('./agent-skills-release-evidence.json');

const repository = 'universal-ai-film/universal-ai-film-director';
const web = 'https://github.com/' + repository;
const filename = 'universal-ai-film-director-skills.zip';
const tagPattern = /^v(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)$/;
const shaPattern = /^[a-f0-9]{40}$/;
const digestPattern = /^[a-f0-9]{64}$/;
const maxZipBytes = 64 * 1024 * 1024;
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

function validateInputs({ tag, source, digest }) {
  assert(typeof tag === 'string' && tag.length <= 64 && tagPattern.test(tag) && tag.trim() === tag,
    'Expected a stable version tag such as v2.8.0');
  assert(typeof source === 'string' && source.length === 40 && shaPattern.test(source),
    'Expected a full lowercase Git commit SHA');
  assert(typeof digest === 'string' && digest.length === 64 && digestPattern.test(digest),
    'Expected a full lowercase ZIP SHA-256');
  const pin = evidence[tag];
  assert(pin && pin.sourceSha === source, 'No reviewed Agent package evidence for this tag and source commit');
  assert.equal(digest, pin.sha256, 'Approved ZIP digest differs from reviewed Agent package evidence');
  return pin;
}

function verifyDispatch(env, publishing) {
  assert(env.GITHUB_EVENT_NAME === 'workflow_dispatch' && env.GITHUB_REF === 'refs/heads/main'
    && env.GITHUB_REPOSITORY === repository, 'Publication requires a manual dispatch from canonical Director main');
  if (publishing) {
    assert.equal(env.RELEASE_ENVIRONMENT_AUTHORIZED, 'enabled', 'Publication environment authorization is unavailable');
  }
}

async function verifyRelease(api, { tag, source }, expected) {
  const release = await api.json('/releases/tags/' + tag);
  assert(Number.isSafeInteger(release.id) && release.id > 0 && release.tag_name === tag
    && release.draft === false && release.prerelease === false && typeof release.immutable === 'boolean'
    && release.published_at && release.html_url === web + '/releases/tag/' + tag,
  'Expected an existing published stable Director release');
  const ref = await api.json('/git/ref/tags/' + tag);
  assert.equal(ref.ref, 'refs/tags/' + tag, 'Ambiguous Git tag ref');
  let object = ref.object;
  const seen = new Set();
  while (object?.type === 'tag') {
    assert(typeof object.sha === 'string' && object.sha.length === 40 && shaPattern.test(object.sha)
      && seen.size < 8 && !seen.has(object.sha), 'Invalid annotated tag chain');
    seen.add(object.sha);
    const annotation = await api.json('/git/tags/' + object.sha);
    assert.equal(annotation.sha, object.sha, 'Unexpected annotated tag identity');
    object = annotation.object;
  }
  assert(object?.type === 'commit' && object.sha === source, 'Release tag resolves to a different source commit');
  const identity = { releaseId: release.id, tagObjectSha: ref.object.sha };
  if (expected) assert.deepEqual(identity, expected, 'Release or tag identity changed during publication');
  return { release, identity };
}

function verifyCandidate(bytes, expectedDigest, expectedSize) {
  assert(bytes.length <= maxZipBytes && bytes.length === expectedSize, 'ZIP byte size differs from qualified candidate');
  assert.equal(hash(bytes), expectedDigest, 'ZIP SHA-256 differs from approved digest');
}

function readCandidateSnapshot(archive, expectedSize) {
  assert(Number.isSafeInteger(expectedSize) && expectedSize > 0 && expectedSize <= maxZipBytes,
    'Invalid approved ZIP byte size');
  // Read at most one extra byte to detect an oversized file without consulting path metadata.
  const buffer = Buffer.alloc(expectedSize + 1);
  const fd = fs.openSync(archive, 'r');
  let length = 0;
  try {
    while (length < buffer.length) {
      const read = fs.readSync(fd, buffer, length, buffer.length - length, null);
      if (read === 0) break;
      length += read;
    }
  } finally {
    fs.closeSync(fd);
  }
  return buffer.subarray(0, length);
}

function verifyBuilds(first, second, input, pin) {
  assert(first.equals(second), 'Independent ZIP builds differ');
  verifyCandidate(first, input.digest, pin.zipBytes);
  verifyCandidate(second, input.digest, pin.zipBytes);
}

async function matchingAsset(api, releaseId) {
  const matches = [];
  for (let page = 1; ; page++) {
    const assets = await api.json('/releases/' + releaseId + '/assets?per_page=100&page=' + page);
    assert(Array.isArray(assets) && assets.length <= 100 && page <= 100, 'Unexpected release asset inventory');
    matches.push(...assets.filter(asset => asset.name === filename));
    if (assets.length < 100) break;
  }
  assert(matches.length <= 1, 'Multiple release assets have the official filename');
  return matches[0];
}

async function publishCandidate(api, input, identity, archive, manifest) {
  const snapshot = readCandidateSnapshot(archive, manifest.compressedBytes);
  verifyCandidate(snapshot, input.digest, manifest.compressedBytes);
  await publish(api, input, identity, snapshot, manifest);
}

async function publish(api, input, identity, candidate, manifest) {
  let current = await verifyRelease(api, input, identity);
  let asset = await matchingAsset(api, current.release.id);
  if (asset) {
    manifest.publicationStatus = 'existing-asset-unverified';
  } else {
    await api.checkWritePermission();
    current = await verifyRelease(api, input, identity);
    assert.equal(current.release.immutable, false, 'Release is immutable and the official asset is absent');
    manifest.publicationStatus = 'upload-outcome-uncertain';
    let uploadFailed = false;
    try {
      await api.upload(current.release.id, candidate);
    } catch (error) {
      uploadFailed = true;
      manifest.uploadError = error.message;
    }
    await verifyRelease(api, input, identity);
    asset = await matchingAsset(api, current.release.id);
    assert(asset, 'Official asset is absent after the upload attempt. Rerun after checking the release.'
      + (uploadFailed ? ' ' + manifest.uploadError : ''));
    manifest.publicationStatus = uploadFailed ? 'asset-recovered-unverified' : 'uploaded-unverified';
  }

  manifest.downloadVerificationStatus = 'FAIL';
  if (Number.isSafeInteger(asset.id) && asset.id > 0) manifest.assetId = asset.id;
  manifest.assetState = asset.state ?? null;
  const expectedUrl = current.release.html_url.replace('/tag/', '/download/') + '/' + filename;
  assert(manifest.assetId && asset.state === 'uploaded'
    && asset.browser_download_url === expectedUrl,
  'Official asset metadata is incomplete or invalid. Owner review is required.');
  manifest.assetUrl = expectedUrl;
  manifest.publishedAt = asset.created_at ?? null;
  assert.equal(asset.size, candidate.length, 'Existing official asset conflicts with the approved ZIP size');
  const downloaded = await api.download(asset.id, candidate.length);
  verifyCandidate(downloaded, input.digest, candidate.length);
  assert(downloaded.equals(candidate), 'Downloaded official asset differs from the qualified bytes');
  await verifyRelease(api, input, identity);
  const confirmed = await matchingAsset(api, current.release.id);
  assert(confirmed?.id === asset.id && confirmed.state === 'uploaded'
    && confirmed.size === asset.size && confirmed.browser_download_url === expectedUrl,
  'Official asset identity changed during download verification');
  manifest.downloadVerificationStatus = 'PASS';
  manifest.publicationStatus = {
    'existing-asset-unverified': 'already-published',
    'asset-recovered-unverified': 'verified-after-upload-error',
    'uploaded-unverified': 'published',
  }[manifest.publicationStatus];
}

function github(token) {
  assert(token, 'GitHub token unavailable');
  const base = 'https://api.github.com/repos/' + repository;
  const headers = { authorization: 'Bearer ' + token, accept: 'application/vnd.github+json',
    'x-github-api-version': '2022-11-28' };
  async function request(url, options = {}) {
    const response = await fetch(url, { ...options, redirect: 'manual', signal: AbortSignal.timeout(60000),
      headers: { ...headers, ...options.headers } });
    return response;
  }
  function check(response, operation) {
    assert(response.ok, operation + ' failed (HTTP ' + response.status + ')');
    return response;
  }
  return {
    async json(path) {
      return (await check(await request(base + path), 'GitHub API ' + path)).json();
    },
    async checkWritePermission() {
      const repo = await this.json('');
      // The workflow grants contents: write. GitHub can omit push metadata for installation tokens.
      assert(repo.full_name === repository && repo.archived === false && repo.disabled === false
        && repo.permissions?.push !== false, 'Repository is protected or publication permission is denied');
    },
    async upload(releaseId, bytes) {
      const url = 'https://uploads.github.com/repos/' + repository + '/releases/' + releaseId
        + '/assets?name=' + filename;
      const response = await request(url, { method: 'POST', headers: { 'content-type': 'application/zip' }, body: bytes });
      check(response, 'Release asset upload');
      await response.body?.cancel();
    },
    async download(assetId, size) {
      let response = await request(base + '/releases/assets/' + assetId,
        { headers: { accept: 'application/octet-stream' } });
      if (response.status === 302) {
        const url = new URL(response.headers.get('location'));
        assert(url.origin === 'https://release-assets.githubusercontent.com' && !url.username && !url.password,
          'Unexpected GitHub release asset redirect');
        await response.body?.cancel();
        response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(60000) });
      }
      assert.equal(response.status, 200, 'Release asset download failed');
      const reader = response.body.getReader();
      const chunks = [];
      let received = 0;
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          received += value.length;
          assert(received <= size, 'Downloaded official asset exceeds the approved size');
          chunks.push(value);
        }
      } finally {
        await reader.cancel();
      }
      return Buffer.concat(chunks, received);
    },
  };
}

function newManifest(env, input, pin) {
  const skillPackageIds = [...require('../tests/validate_repo.js').names].sort();
  assert.deepEqual(Object.keys(pin.managedPackageDigests).sort(), skillPackageIds);
  assert(Object.values(pin.managedPackageDigests).every(value => value.length === 64 && digestPattern.test(value)));
  return {
    format: 'director-agent-skills-publication', version: 1, directorVersion: input.tag.slice(1),
    releaseTag: input.tag, sourceSha: input.source, repository, releaseUrl: web + '/releases/tag/' + input.tag,
    assetUrl: null, archiveFilename: filename, archiveSha256: input.digest, compressedBytes: pin.zipBytes,
    expandedBytes: pin.expandedBytes, zipEntryCount: pin.entries, skillPackageIds,
    managedPackageDigests: pin.managedPackageDigests, managedDigestEvidence: pin.managedDigestEvidence,
    licenseSha256: pin.licenseSha256, qualificationStatus: 'PASS', publicationStatus: 'not-started',
    downloadVerificationStatus: 'NOT_RUN', publishedAt: null, workflowSha: env.GITHUB_SHA,
    workflowRunId: env.GITHUB_RUN_ID, publicationRunAttempt: env.GITHUB_RUN_ATTEMPT,
    workflowRunUrl: web + '/actions/runs/' + env.GITHUB_RUN_ID,
  };
}

async function main(mode, env) {
  assert(['preflight', 'qualify', 'publish'].includes(mode), 'Invalid publication phase');
  verifyDispatch(env, mode === 'publish');
  const input = { tag: env.RELEASE_TAG, source: env.SOURCE_SHA, digest: env.EXPECTED_ZIP_SHA256 };
  const pin = validateInputs(input);
  const dir = env.CANDIDATE_DIR;
  const git = (...args) => execFileSync('git', args, { cwd: join(__dirname, '..'), encoding: 'utf8' }).trim();

  if (mode === 'preflight') {
    const { identity } = await verifyRelease(github(env.GH_TOKEN), input);
    assert.equal(git('rev-parse', '--verify', input.source + '^{commit}'), input.source);
    git('merge-base', '--is-ancestor', input.source, env.GITHUB_SHA);
    fs.appendFileSync(env.GITHUB_OUTPUT, 'release-id=' + identity.releaseId + '\ntag-object-sha='
      + identity.tagObjectSha + '\n');
    return;
  }

  const identity = { releaseId: Number(env.RELEASE_ID), tagObjectSha: env.TAG_OBJECT_SHA };
  assert(Number.isSafeInteger(identity.releaseId) && identity.releaseId > 0
    && typeof identity.tagObjectSha === 'string' && shaPattern.test(identity.tagObjectSha), 'Missing preflight identity');
  const manifest = { ...newManifest(env, input, pin), ...identity };
  const report = join(dir, 'qualification.json');
  const archive = join(dir, filename);
  if (mode === 'qualify') {
    fs.mkdirSync(dir);
    const { build } = require('./build-agent-skills.js');
    const second = join(env.RUNNER_TEMP, 'independent-agent-skills.zip');
    const firstReport = build(archive, input.source);
    const secondReport = build(second, input.source);
    assert.deepEqual(firstReport, secondReport, 'Independent ZIP build reports differ');
    for (const field of ['sha256', 'zipBytes', 'expandedBytes', 'entries', 'licenseSha256']) {
      assert.equal(firstReport[field], pin[field], 'Unexpected build result for ' + field);
    }
    assert.equal(firstReport.commit, input.source);
    verifyBuilds(fs.readFileSync(archive), fs.readFileSync(second), input, pin);
    execFileSync('unzip', ['-tq', archive], { stdio: 'inherit' });
    fs.writeFileSync(report, JSON.stringify({ ...manifest, reproducibilityStatus: 'PASS' }, null, 2) + '\n');
    return;
  }

  try {
    assert(/^[1-9][0-9]*$/.test(env.CANDIDATE_ARTIFACT_ID ?? ''), 'Missing qualification artifact ID');
    const qualification = JSON.parse(fs.readFileSync(report));
    // GitHub can rerun only failed jobs, retaining the immutable artifact from an earlier attempt.
    assert(/^[1-9][0-9]*$/.test(qualification.publicationRunAttempt)
      && Number(qualification.publicationRunAttempt) <= Number(manifest.publicationRunAttempt),
    'Invalid qualification run attempt');
    assert.deepEqual(qualification, { ...manifest, publicationRunAttempt: qualification.publicationRunAttempt,
      reproducibilityStatus: 'PASS' }, 'Candidate report does not match this workflow and its approved inputs');
    manifest.qualificationRunAttempt = qualification.publicationRunAttempt;
    manifest.qualificationArtifactId = env.CANDIDATE_ARTIFACT_ID;
    manifest.reproducibilityStatus = 'PASS';
    await publishCandidate(github(env.GH_TOKEN), input, identity, archive, manifest);
  } catch (error) {
    manifest.error = error.message;
    throw error;
  } finally {
    const result = JSON.stringify(manifest, null, 2) + '\n';
    fs.writeFileSync(join(env.RUNNER_TEMP, 'agent-skills-publication.json'), result);
    fs.appendFileSync(env.GITHUB_STEP_SUMMARY, '## Agent skills publication\n\n```json\n' + result + '```\n');
  }
}

if (require.main === module) {
  main(process.argv[2], process.env).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { validateInputs, verifyDispatch, verifyRelease, verifyBuilds, publish, publishCandidate };
