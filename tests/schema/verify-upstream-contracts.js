'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../..');
const upstream = path.join(root, 'node_modules/@universal-ai-film/contracts/contracts');
assert.equal(JSON.parse(fs.readFileSync(path.join(upstream, '../package.json'), 'utf8')).version, '1.0.0');
for (const name of ['project-bible.schema.json', 'handoff.schema.json', 'project-snapshot.schema.json']) {
  const canonical = fs.readFileSync(path.join(upstream, name));
  for (const dir of ['contracts', 'skills/universal-ai-film-director/assets']) {
    assert.ok(fs.readFileSync(path.join(root, dir, name)).equals(canonical),
      'Canonical Contracts mismatch: ' + dir + '/' + name);
  }
}
console.log('PASS: three shared schemas match the resolved Contracts npm package');
