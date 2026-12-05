
'use strict';

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { build, validatePayload } = require('../../scripts/build-agent-skills.js');

const root = path.join(__dirname, '../..');
const git = (...args) => execFileSync('git', args, { cwd: root });
const ids = [
  'film-cinematography', 'film-continuity-qa', 'film-sound-direction', 'film-storytelling',
  'film-video-production', 'film-visual-direction', 'universal-ai-film-director',
];

test('two builds retain exactly the committed file paths and bytes', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'director-agent-'));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const first = path.join(temp, 'first.zip');
  const second = path.join(temp, 'second.zip');
  const report = build(first);
  assert.deepEqual(build(second, report.commit), report);
  const bytes = fs.readFileSync(first);
  assert.deepEqual(bytes, fs.readFileSync(second));
  assert.equal(bytes.length, report.zipBytes);

  const expected = git('ls-tree', '-r', '-z', '--name-only', report.commit, '--', 'LICENSE', 'skills')
    .toString().split('\0').filter(Boolean).sort();
  const actual = [];
  let expanded = 0;
  let offset = 0;
  while (bytes.readUInt32LE(offset) === 0x04034b50) {
    assert.equal(bytes.readUInt16LE(offset + 8), 0);
    const size = bytes.readUInt32LE(offset + 22);
    const nameStart = offset + 30;
    const nameEnd = nameStart + bytes.readUInt16LE(offset + 26);
    const name = bytes.toString('utf8', nameStart, nameEnd);
    actual.push(name);
    assert.equal(bytes.readUInt16LE(offset + 28), 0);
    assert.deepEqual(bytes.subarray(nameEnd, nameEnd + size), git('cat-file', 'blob', report.commit + ':' + name));
    expanded += size;
    offset = nameEnd + size;
  }
  assert.equal(bytes.readUInt32LE(offset), 0x02014b50);
  assert.deepEqual(actual, expected);
  assert.equal(report.entries, actual.length);
  assert.equal(report.expandedBytes, expanded);
  assert.deepEqual(actual.filter(name => /^skills\/[^/]+\/SKILL\.md$/.test(name))
    .map(name => name.split('/')[1]), ids);
});

test('rejects invalid collection contents before writing an archive', () => {
  const baseline = new Map([['LICENSE', git('cat-file', 'blob', 'HEAD:LICENSE')]]);
  for (const id of ids) {
    baseline.set('skills/' + id + '/SKILL.md', Buffer.from('---\nname: ' + id + '\n---\n'));
    baseline.set('skills/' + id + '/references/guide.md', Buffer.from('Guide'));
  }
  assert.doesNotThrow(() => validatePayload(baseline));
  const prefix = 'skills/film-cinematography/';
  for (const [name, bytes, error] of [
    ['LICENSE', Buffer.from('MIT License'), /original full MIT LICENSE/],
    [prefix + 'SKILL.md', Buffer.from('---\nname: another-skill\n'), /Incorrect skill identity/],
    [prefix + 'references/guide.md', Buffer.from('[Missing](missing.md)'), /Missing isolated reference/],
    [prefix + 'references/Guide.md', Buffer.alloc(0), /unsafe skill path/],
    [prefix + '../SKILL.md', Buffer.alloc(0), /unsafe skill path/],
    [prefix + 'references/aux.md', Buffer.alloc(0), /unsafe skill path/],
    [prefix + 'references/extra.md', Buffer.from('504b0304', 'hex'), /Nested archive/],
    [prefix + 'references/extra.md', Buffer.alloc(1024 * 1024 + 1), /File exceeds/],
    ['skills/unexpected/SKILL.md', Buffer.alloc(0), /unsafe skill path/],
    ['.claude-plugin/plugin.json', Buffer.alloc(0), /unsafe skill path/],
  ]) {
    assert.throws(() => validatePayload(new Map([...baseline, [name, bytes]])), error, name);
  }
  const withoutLicense = new Map(baseline);
  withoutLicense.delete('LICENSE');
  assert.throws(() => validatePayload(withoutLicense), /original full MIT LICENSE/);
  const oversized = new Map(baseline);
  for (const suffix of ['a', 'b', 'c', 'd']) {
    oversized.set(prefix + 'references/' + suffix + '.md', Buffer.alloc(1024 * 1024));
  }
  assert.throws(() => validatePayload(oversized), /Package exceeds 4 MiB/);
  baseline.delete(prefix + 'references/guide.md');
  assert.throws(() => validatePayload(baseline), /Missing required files/);
});
