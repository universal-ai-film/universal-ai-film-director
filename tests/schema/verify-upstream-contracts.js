'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
function verify(root) {
  const upstream = path.join(root, 'node_modules/@universal-ai-film/contracts/contracts');
  const metadata = JSON.parse(fs.readFileSync(path.join(upstream, '../package.json'), 'utf8'));
  assert.equal(metadata.name, '@universal-ai-film/contracts', 'Unexpected Contracts package name');
  assert.equal(metadata.version, '1.0.0', 'Unexpected Contracts package version');
  for (const name of ['project-bible.schema.json', 'handoff.schema.json', 'project-snapshot.schema.json']) {
    const canonical = fs.readFileSync(path.join(upstream, name));
    for (const dir of ['contracts', 'skills/universal-ai-film-director/assets']) {
      assert.ok(fs.readFileSync(path.join(root, dir, name)).equals(canonical),
        'Canonical Contracts mismatch: ' + dir + '/' + name);
    }
  }
}
if (require.main === module) {
  verify(path.resolve(__dirname, '../..'));
  console.log('PASS: three shared schemas match the resolved Contracts npm package');
}
module.exports = { verify };
