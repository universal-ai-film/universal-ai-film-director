'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { verify } = require('../schema/verify-upstream-contracts.js');
const names = ['project-bible.schema.json', 'handoff.schema.json', 'project-snapshot.schema.json'];
const upstream = 'node_modules/@universal-ai-film/contracts';
const dirs = [upstream + '/contracts', 'skills/universal-ai-film-director/assets'];
function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'v28-contracts-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const dir of dirs) {
    fs.mkdirSync(path.join(root, dir), { recursive: true });
    for (const name of names) fs.copyFileSync(path.resolve(__dirname, '../../skills/universal-ai-film-director/assets', name), path.join(root, dir, name));
  }
  fs.writeFileSync(path.join(root, upstream, 'package.json'), JSON.stringify({ name: '@universal-ai-film/contracts', version: '1.0.0' }));
  return root;
}
test('upstream verifier accepts matching isolated schemas', t => verify(fixture(t)));
for (const [name, version, error] of [['wrong-package', '1.0.0', /package name/], ['@universal-ai-film/contracts', '1.0.1', /package version/]]) {
  test('upstream verifier rejects invalid identity: ' + name + '@' + version, t => {
    const root = fixture(t);
    fs.writeFileSync(path.join(root, upstream, 'package.json'), JSON.stringify({ name, version }));
    assert.throws(() => verify(root), error);
  });
}
for (const dir of dirs) {
  for (const name of names) {
    test('upstream verifier rejects byte drift: ' + dir + '/' + name, t => {
      const root = fixture(t);
      fs.appendFileSync(path.join(root, dir, name), ' ');
      assert.throws(() => verify(root), /Canonical Contracts mismatch/);
    });
    test('upstream verifier rejects missing schema: ' + dir + '/' + name, t => {
      const root = fixture(t);
      fs.unlinkSync(path.join(root, dir, name));
      assert.throws(() => verify(root), { code: 'ENOENT' });
    });
  }
}
