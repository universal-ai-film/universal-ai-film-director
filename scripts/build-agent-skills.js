
'use strict';

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { crc32 } = require('node:zlib');
const { names } = require('../tests/validate_repo.js');
const { validateLocalReferences } = require('../tests/package/validate-package.js');

const MiB = 1024 * 1024;
const LICENSE_SHA = 'a0100c4c45455d8b209ab008dcee278b1a44dba3c5e15cb7e2d9e1fdfa7cc0fd';
const SAFE_FILE = /^(?:SKILL\.md|references\/[a-z0-9-]+\.md|assets\/[a-z0-9-]+\.(?:md|schema\.json)|scripts\/runtime\.js)$/;
const DEVICE = /^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i;
const ARCHIVE_MAGIC = [
  '504b0304', '504b0506', '504b0708', '1f8b08', '425a68',
  'fd377a585a00', '377abcaf271c', '526172211a07', '28b52ffd',
].map(hex => Buffer.from(hex, 'hex'));

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function validatePayload(files) {
  const license = files.get('LICENSE');
  assert(license && sha256(license) === LICENSE_SHA, 'Expected the original full MIT LICENSE');
  assert(files.size <= 8192, 'Too many ZIP entries');

  const packages = new Map(names.map(name => [name, new Map()]));
  let expanded = 0;
  for (const [path, bytes] of files) {
    assert(bytes.length <= MiB, 'File exceeds 1 MiB: ' + path);
    expanded += bytes.length;
    if (path === 'LICENSE') continue;

    const match = /^skills\/([^/]+)\/(.+)$/.exec(path);
    const skill = match && packages.get(match[1]);
    const relative = match && match[2];
    assert(skill && path.length <= 512 && SAFE_FILE.test(relative)
      && !relative.endsWith('\n') && !relative.endsWith('\r')
      && relative.split('/').every(part => part.length <= 255 && !DEVICE.test(part)),
    'Unexpected or unsafe skill path: ' + path);
    // The allowlist fixes the case of SKILL.md and uses lowercase for all other paths.
    assert(!ARCHIVE_MAGIC.some(magic => bytes.subarray(0, magic.length).equals(magic))
      && bytes.toString('ascii', 257, 262) !== 'ustar', 'Nested archive: ' + path);
    skill.set(relative, bytes);
  }
  assert(expanded <= 128 * MiB, 'Expanded ZIP exceeds 128 MiB');

  for (const [name, skill] of packages) {
    const read = file => skill.get(file).toString('utf8').replace(/\r\n/g, '\n');
    assert(skill.has('SKILL.md') && skill.has('references/guide.md'), 'Missing required files: ' + name);
    assert(read('SKILL.md').startsWith('---\nname: ' + name + '\n'), 'Incorrect skill identity: ' + name);
    // Agent counts the attached root LICENSE and implicit parent directories.
    const directories = new Set([...skill.keys()].filter(file => file.includes('/')).map(file => file.split('/')[0]));
    assert(skill.size + 1 <= 128 && skill.size + directories.size + 1 <= 256, 'Too many package entries: ' + name);
    const size = [...skill.values()].reduce((total, bytes) => total + bytes.length, license.length);
    assert(size <= 4 * MiB, 'Package exceeds 4 MiB: ' + name);
    validateLocalReferences([...skill.keys()], read);
  }
  return expanded;
}

// ZIP32 with stored regular files, implicit directories, and a fixed DOS date (1980-01-01).
// All unspecified fields are zero, including time, flags, extras and comments.
function storedZip(files) {
  const locals = [];
  const central = [];
  let offset = 0;
  let centralSize = 0;
  for (const path of [...files.keys()].sort()) {
    const name = Buffer.from(path, 'ascii');
    const bytes = files.get(path);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(10, 4); // ZIP 1.0, stored
    local.writeUInt16LE(0x21, 12);
    local.writeUInt32LE(crc32(bytes), 14);
    local.writeUInt32LE(bytes.length, 18);
    local.writeUInt32LE(bytes.length, 22);
    local.writeUInt16LE(name.length, 26);

    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(0x030a, 4); // Unix, ZIP 1.0
    local.copy(entry, 6, 4, 30);
    entry.writeUInt32LE(0o100644 * 65536, 38);
    entry.writeUInt32LE(offset, 42);
    locals.push(local, name, bytes);
    central.push(entry, name);
    offset += local.length + name.length + bytes.length;
    centralSize += entry.length + name.length;
  }

  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.size, 8);
  end.writeUInt16LE(files.size, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  assert(offset + centralSize + end.length <= 64 * MiB, 'ZIP exceeds 64 MiB');
  return Buffer.concat([...locals, ...central, end]);
}

function build(output, ref = 'HEAD') {
  const git = (...args) => execFileSync('git', args, { cwd: join(__dirname, '..'), maxBuffer: MiB + 1 });
  const commit = git('rev-parse', '--verify', '--end-of-options', ref + '^{commit}').toString().trim();
  const files = new Map();
  const tree = git('ls-tree', '-rlz', commit, '--', 'LICENSE', 'skills');
  const inventory = new TextDecoder('utf-8', { fatal: true }).decode(tree).split('\0').slice(0, -1);
  assert(inventory.length <= 8192, 'Too many ZIP entries');
  let expanded = 0;
  for (const item of inventory) {
    const match = /^(?:100644|100755) blob ([a-f0-9]+) +([0-9]+)\t(.+)$/s.exec(item);
    assert(match, 'Expected a regular Git blob: ' + item);
    const [, oid, length, path] = match;
    expanded += Number(length);
    assert(Number(length) <= MiB && expanded <= 128 * MiB, 'Payload exceeds intake limits: ' + path);
    assert(!files.has(path), 'Duplicate path: ' + path);
    files.set(path, git('cat-file', 'blob', oid));
  }
  validatePayload(files);
  const zip = storedZip(files);
  writeFileSync(output, zip, { flag: 'wx' });
  return { commit, sha256: sha256(zip), zipBytes: zip.length, expandedBytes: expanded,
    entries: files.size, licenseSha256: sha256(files.get('LICENSE')) };
}

if (require.main === module) {
  const [, , output, ref, ...extra] = process.argv;
  assert(output && !extra.length, 'Usage: node scripts/build-agent-skills.js OUTPUT.zip [COMMIT]');
  console.log(JSON.stringify(build(output, ref), null, 2));
}

module.exports = { build, validatePayload };
