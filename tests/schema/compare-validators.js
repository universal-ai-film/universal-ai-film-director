'use strict';
// DI-02 experimental comparison only. Never rewrites tracked skills or publishes packages.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFileSync, spawnSync } = require('node:child_process');
const { performance } = require('node:perf_hooks');
const esbuild = require('esbuild');
const standaloneCode = require('ajv/dist/standalone').default;
const { verify } = require('./verify-upstream-contracts');
const { validatePayload } = require('../../scripts/build-agent-skills');
const { newProject, validateProject, validateProposal, recordProposal } = require('../../scripts/project-contracts');
const { createProjectSnapshot } = require('../../scripts/project-snapshot');
const { exportCheckpoint, importCheckpoint } = require('../../scripts/checkpoint-envelope');
const root = path.resolve(__dirname, '../..');
const names = { projectBible: 'project-bible', handoff: 'handoff', projectSnapshot: 'project-snapshot' };
const assetDir = path.join(root, 'skills/universal-ai-film-director/assets');
const schemas = Object.fromEntries(Object.entries(names).map(([key, name]) =>
  [key, JSON.parse(fs.readFileSync(path.join(assetDir, name + '.schema.json'), 'utf8'))]));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const sort = a => a.sort((x, y) => x < y ? -1 : x > y ? 1 : 0);

// Used verbatim by both the in-process reference and the full-compiler prototype.
function compile(schemas, names, source) {
  const Ajv2020 = require('ajv/dist/2020').default;
  const addFormats = require('ajv-formats');
  const ajv = new Ajv2020({ allErrors: true, strict: true, strictRequired: false,
    code: { source } });
  addFormats(ajv);
  for (const [key, name] of Object.entries(names)) ajv.addSchema(schemas[key], name + '.schema.json');
  const validators = Object.fromEntries(Object.entries(names).map(([key, name]) =>
    [key, ajv.getSchema(name + '.schema.json')]));
  return { ajv, validators };
}

function fixtures(externalDir) {
  const cases = [];
  const add = (name, type, data, expected) => cases.push({ name, type, data, expected });
  const p = newProject('di02-fixture');
  const q = { contract_version: '2.0', project_id: p.project_id, request_id: 'req-1',
    origin: 'film-storytelling', stage: 'script', input_revision: p.revision, status: 'PROPOSED',
    proposed_artifact: { id: 'draft-1', revision: 1, kind: 'script' },
    provenance: { kind: 'AGENT_DRAFT', evidence_ref: null }, required_authorization: ['script_user_approval'] };
  const shot = { id: 'SH01', revision: 1, state: 'DRAFT', continuity_refs: [], issues: [] };
  const s = createProjectSnapshot(p);
  add('baseline project', 'projectBible', p, true);
  add('baseline handoff', 'handoff', q, true);
  add('baseline snapshot', 'projectSnapshot', s, true);
  const legacyMalformed = structuredClone(p);
  legacyMalformed.gates.script.extra = true;
  add('legacy malformed emitted snapshot shape', 'projectSnapshot', { ...s, gates: legacyMalformed.gates }, false);
  function mutate(name, type, base, fn, expected = false) {
    const data = structuredClone(base); fn(data); add(name, type, data, expected);
  }
  mutate('unknown root', 'projectBible', p, x => { x.extra = true; });
  mutate('unknown nested gate', 'projectBible', p, x => { x.gates.script.extra = true; });
  mutate('missing shot fields', 'projectBible', p, x => { x.shots = [{ id: 'SH01', revision: 1, state: 'DRAFT' }]; });
  mutate('stored malformed proposal', 'projectBible', p, x => {
    x.proposals = [{ ...q }]; delete x.proposals[0].contract_version;
  });
  mutate('unknown authorization', 'projectBible', p, x => { x.authorization.extra = false; });
  mutate('wrong project version', 'projectBible', p, x => { x.schema_version = '3.0'; });
  mutate('operational GO', 'projectBible', p, x => { x.authorization.production_go = true; });
  mutate('missing gate evidence', 'projectBible', p, x => { x.gates.script = { approved: true, version: 'v1' }; });
  mutate('locked shot no asset', 'projectBible', p, x => { x.shots = [{ ...shot, state: 'LOCKED' }]; });
  mutate('duplicate continuity refs', 'projectBible', p, x => { x.shots = [{ ...shot, continuity_refs: ['A', 'A'] }]; });
  mutate('valid shot', 'projectBible', p, x => { x.shots = [shot]; }, true);
  mutate('valid local ref', 'projectBible', p, x => { x.proposals = [q]; }, true);
  mutate('forged stored approval', 'projectBible', p, x => { x.proposals = [{ ...q, status: 'APPROVED' }]; });
  mutate('snapshot wrong version', 'projectSnapshot', s, x => { x.contract_version = '2.0'; });
  mutate('snapshot publication flag', 'projectSnapshot', s, x => { x.authorization.publication_allowed = true; });
  mutate('snapshot nested unknown', 'projectSnapshot', s, x => { x.gates.script.extra = true; });
  mutate('snapshot negative count', 'projectSnapshot', s, x => { x.workflow.proposal_count = -1; });
  mutate('handoff wrong version', 'handoff', q, x => { x.contract_version = '3.0'; });
  mutate('handoff forged approval', 'handoff', q, x => { x.status = 'APPROVED'; });
  mutate('handoff forged provenance', 'handoff', q, x => { x.provenance.kind = 'DIRECT_INSPECTION'; });
  mutate('handoff duplicate permission', 'handoff', q, x => { x.required_authorization.push(x.required_authorization[0]); });
  mutate('handoff missing provenance ref', 'handoff', q, x => { delete x.provenance.evidence_ref; });
  // Cover every specialist/stage pair through both the standalone Handoff and cross-file reference.
  for (const rule of schemas.handoff.allOf) for (const stage of schemas.handoff.properties.stage.enum) {
    const proposal = { ...q, stage, origin: rule.if.properties.origin.const };
    const expected = rule.then.properties.stage.enum.includes(stage);
    add('routing ' + proposal.origin + '/' + stage, 'handoff', proposal, expected);
    add('embedded routing ' + proposal.origin + '/' + stage, 'projectBible', { ...p, proposals: [proposal] }, expected);
  }
  const budget = structuredClone(p);
  budget.shots = [shot];
  budget.budget_plan = { currency: 'EUR', ceiling_minor: 0, shots: [{ shot_id: 'SH01', selected_option_id: 'manual',
    options: [{ id: 'manual', method: 'MANUAL', currency: 'EUR', cost_minor: 0, confidence: 'KNOWN',
      source: 'fixture', observed_on: '2026-02-28' }] }] };
  add('valid date format', 'projectBible', budget, true);
  mutate('invalid calendar date format', 'projectBible', budget, x => { x.budget_plan.shots[0].options[0].observed_on = '2026-02-30'; });
  // Schema-valid semantic negatives must not be confused with schema failures.
  const history = recordProposal(p, q);
  add('historical proposal base revision', 'projectBible', history, true);
  add('stale proposal shape only', 'handoff', { ...q, input_revision: 2 }, true);
  mutate('duplicate shot identity shape only', 'projectBible', p, x => { x.shots = [shot, structuredClone(shot)]; }, true);
  for (const [name, fn] of [
    ['stale proposal', () => validateProposal(p, { ...q, input_revision: 2 })],
    ['duplicate request', () => validateProposal(history, { ...q, input_revision: history.revision })],
    ['duplicate shot identity', () => validateProject({ ...p, shots: [shot, structuredClone(shot)] })],
    ['locked without asset', () => validateProject({ ...p, shots: [{ ...shot, state: 'LOCKED' }] })],
    ['forged provenance', () => validateProposal(p, { ...q, provenance: { ...q.provenance, kind: 'DIRECT_INSPECTION' } })],
    ['HOLD violation', () => validateProject({ ...p, authorization: { ...p.authorization, production_go: true } })],
    ['corrupted checksum', () => importCheckpoint(exportCheckpoint(p).replace(/sha256:[a-f0-9]{64}/, 'sha256:' + '0'.repeat(64)))],
  ]) assert.throws(fn, undefined, name);
  if (externalDir) for (const validity of ['valid', 'invalid']) for (const [type, name] of Object.entries(names)) {
    const data = JSON.parse(fs.readFileSync(path.join(externalDir, validity, name + '.json'), 'utf8'));
    add('Contracts fixture ' + validity + '/' + name, type, data, validity === 'valid');
  }
  return cases;
}

function check(validator, fixture) {
  const data = structuredClone(fixture.data);
  const valid = validator(data);
  assert.equal(valid, fixture.expected, fixture.name + ': ' + JSON.stringify(validator.errors));
  assert.deepEqual(data, fixture.data, fixture.name + ': input mutation');
  fixture.errorCategories = (validator.errors || []).map(({ keyword, instancePath }) => ({ keyword, instancePath }));
}

// Bundle only with the mature build tool. No handwritten module loader or schema copy.
function bundle(source) {
  const result = esbuild.buildSync({
    stdin: { contents: source, resolveDir: root, sourcefile: 'di02-entry.js' },
    absWorkingDir: root, bundle: true, write: false, metafile: true, platform: 'node',
    format: 'cjs', target: 'node22', minify: true, legalComments: 'inline', logLevel: 'silent',
  });
  assert.equal(result.outputFiles.length, 1);
  const externals = Object.values(result.metafile.outputs).flatMap(x => x.imports).filter(x => x.external).map(x => x.path);
  assert.deepEqual(externals, [], 'Validator must not load external modules');
  const packageNames = sort([...new Set(Object.keys(result.metafile.inputs).flatMap(file => {
    const match = file.replaceAll('\\', '/').match(/^node_modules\/((?:@[^/]+\/)?[^/]+)\//);
    return match ? [match[1]] : [];
  }))]);
  // Include full notices in prototype-size calculations; final distribution legal review is separate.
  const notices = packageNames.map(name => {
    const dir = path.join(root, 'node_modules', name);
    const metadata = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
    const files = sort(fs.readdirSync(dir).filter(x => /^(license|copying|notice)(\..*)?$/i.test(x)));
    assert(files.length, 'Missing package legal notice: ' + name);
    return { name, version: metadata.version, license: metadata.license, files: files.map(file => {
      const bytes = fs.readFileSync(path.join(dir, file));
      const text = bytes.toString('utf8');
      assert(!text.includes('*/'), 'Cannot embed notice without rewriting it: ' + name + '/' + file);
      assert(Buffer.from(text).equals(bytes), 'Non-UTF8 legal notice: ' + name + '/' + file);
      return { file, sha256: sha256(bytes), text };
    }) };
  });
  const legal = '\n/*! DI-02 prototype dependency notices\n' + notices.flatMap(n =>
    n.files.map(f => n.name + '@' + n.version + ' ' + f.file + '\n' + f.text)).join('\n\n') + '\n*/\n';
  const code = result.outputFiles[0].text + legal;
  return { code, bytes: Buffer.byteLength(code), sha256: sha256(code), dependencies: notices.map(n => ({
    ...n, files: n.files.map(({ file, sha256 }) => ({ file, sha256 })),
  })) };
}

function readPayload() {
  const git = (...args) => execFileSync('git', args, { cwd: root, maxBuffer: 8 * 1024 * 1024 });
  const entries = git('ls-tree', '-rlz', 'HEAD', '--', 'LICENSE', 'skills').toString('utf8').split('\0').filter(Boolean);
  return new Map(entries.map(entry => {
    const match = /^(?:100644|100755) blob ([a-f0-9]+) +\d+\t(.+)$/s.exec(entry);
    assert(match, 'Expected regular Git blob');
    return [match[2], git('cat-file', 'blob', match[1])];
  }));
}

function payloadStats(files) {
  const expandedBytes = validatePayload(files);
  const perSkill = {};
  for (const [name, bytes] of files) {
    const match = /^skills\/([^/]+)\//.exec(name);
    if (match) perSkill[match[1]] = (perSkill[match[1]] || files.get('LICENSE').length) + bytes.length;
  }
  // Existing deterministic stored ZIP32 framing: no data compression or extra fields.
  const storedZipBytes = expandedBytes + 22 + [...files.keys()].reduce((sum, name) =>
    sum + 76 + 2 * Buffer.byteLength(name), 0);
  return { expandedBytes, storedZipBytes, perSkill };
}

// Executed in a fresh child per skill/candidate. No repo or npm search path; only the
// existing runtime's node:crypto builtin is allowed after the harness preloads its own tools.
function childMain() {
  const assert = require('node:assert/strict');
  const fs = require('node:fs');
  const path = require('node:path');
  const Module = require('node:module');
  const { performance } = require('node:perf_hooks');
  const [skill, fixturesPath, mode] = process.argv.slice(2);
  const cases = JSON.parse(fs.readFileSync(fixturesPath, 'utf8'));
  const runtimePath = path.join(skill, 'scripts', 'runtime.js');
  const original = Module._load;
  Module._load = function (id, parent, isMain) {
    if (id !== runtimePath && id !== 'node:crypto') throw Error('Forbidden runtime require: ' + id);
    return original.call(this, id, parent, isMain);
  };
  globalThis.fetch = () => { throw Error('Forbidden runtime network fetch'); };
  const before = performance.now();
  const runtime = require(runtimePath);
  const coldMs = performance.now() - before;
  assert.equal(runtime.newProject('isolated').authorization.production_go, false);
  if (mode !== 'baseline') {
    for (const fixture of cases) {
      const data = structuredClone(fixture.data);
      const validator = runtime.__di02[fixture.type];
      assert.equal(validator(data), fixture.expected, fixture.name + ': ' + JSON.stringify(validator.errors));
      assert.deepEqual(data, fixture.data, fixture.name + ': mutation');
      assert.deepEqual((validator.errors || []).map(({ keyword, instancePath }) => ({ keyword, instancePath })),
        fixture.errorCategories, fixture.name + ': error category drift');
    }
  }
  const warmStart = performance.now();
  const repetitions = 5000;
  if (mode === 'baseline') {
    // Baseline helper timing is informational, not semantically comparable to schema validation.
    for (let i = 0; i < repetitions; i++) runtime.validateProject(cases[0].data);
  } else {
    for (let i = 0; i < repetitions; i++) {
      const fixture = cases[i % cases.length];
      assert.equal(runtime.__di02[fixture.type](fixture.data), fixture.expected);
    }
  }
  const warmMs = performance.now() - warmStart;
  console.log(JSON.stringify({ coldMs, warmMs, repetitions, peakRssKiB: process.resourceUsage().maxRSS }));
}

function isolatedRun(files, mode, cases, parentDir) {
  const dir = path.join(parentDir, mode);
  fs.mkdirSync(dir);
  const fixtureFile = path.join(dir, 'fixtures.json');
  fs.writeFileSync(fixtureFile, JSON.stringify(cases));
  const child = path.join(dir, 'child.cjs');
  fs.writeFileSync(child, '(' + childMain.toString() + ')();\n');
  const results = [];
  const skills = sort([...new Set([...files.keys()].filter(name => name.startsWith('skills/'))
    .map(name => name.split('/')[1]))]);
  assert.equal(skills.length, 7);
  for (const skill of skills) {
    // Each fixture install has exactly one skill; no sibling payload or node_modules.
    const installDir = path.join(dir, skill + ' isolated');
    fs.mkdirSync(installDir);
    fs.writeFileSync(path.join(installDir, 'LICENSE'), files.get('LICENSE'));
    for (const [name, bytes] of files) if (name.startsWith('skills/' + skill + '/')) {
      const dest = path.join(installDir, name.slice(('skills/' + skill + '/').length));
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, bytes);
    }
    const flags = ['--no-global-search-paths'];
    if (mode === 'standalone') flags.push('--disallow-code-generation-from-strings');
    const { NODE_PATH, NODE_OPTIONS, NODE_USE_ENV_PROXY, ...env } = process.env;
    for (let trial = 1; trial <= 3; trial++) {
      const run = spawnSync(process.execPath, [...flags, child, installDir, fixtureFile, mode],
        { cwd: installDir, env, encoding: 'utf8', timeout: 30000, maxBuffer: 1024 * 1024 });
      assert.equal(run.status, 0, skill + ': ' + (run.error || run.stderr));
      results.push({ skill, trial, ...JSON.parse(run.stdout) });
    }
    fs.rmSync(installDir, { recursive: true, force: true });
  }
  return results;
}

function main() {
  verify(root);
  assert(process.versions.node.startsWith('22.'), 'Use supported Node.js 22 for qualification');
  const [, , externalDir, ...extra] = process.argv;
  assert(!extra.length, 'Usage: node tests/schema/compare-validators.js [Contracts fixtures directory]');
  const cases = fixtures(externalDir && path.resolve(externalDir));
  const reference = compile(schemas, names, false);
  for (const fixture of cases) check(reference.validators[fixture.type], fixture);
  const source = compile(schemas, names, true);
  const generated = standaloneCode(source.ajv, Object.fromEntries(Object.entries(names).map(([key, name]) =>
    [key, name + '.schema.json'])));
  const dynamic = 'module.exports = (' + compile.toString() + ')(' + JSON.stringify(schemas) + ',' +
    JSON.stringify(names) + ',false).validators;';
  const candidates = { standalone: bundle(generated), compiler: bundle(dynamic) };
  assert.equal(candidates.standalone.sha256, bundle(generated).sha256, 'Non-reproducible standalone bytes');
  assert.equal(candidates.compiler.sha256, bundle(dynamic).sha256, 'Non-reproducible compiler bytes');
  const baseline = readPayload();
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'di02 skills-'));
  try {
    const report = { node: process.version, platform: process.platform, arch: process.arch,
      cases: cases.length, externalFixtures: Boolean(externalDir), baseline: {
        ...payloadStats(baseline), isolated: isolatedRun(baseline, 'baseline', cases, temp),
      } };
    for (const [mode, candidate] of Object.entries(candidates)) {
      const prototype = new Map(baseline);
      for (const [name, bytes] of baseline) if (name.endsWith('/scripts/runtime.js')) {
        // Preserve the existing runtime; attach prototype exports in the same allowlisted file only.
        const appendix = '\n;module.exports.__di02=(function(){const module={exports:{}},exports=module.exports;\n' +
          candidate.code + '\nreturn module.exports;})();\n';
        prototype.set(name, Buffer.concat([bytes, Buffer.from(appendix)]));
      }
      report[mode] = { validatorBytes: candidate.bytes, validatorSha256: candidate.sha256,
        dependencies: candidate.dependencies, ...payloadStats(prototype),
        isolated: isolatedRun(prototype, mode, cases, temp) };
    }
    console.log(JSON.stringify(report, null, 2));
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
}
main();
