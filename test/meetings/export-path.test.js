const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { isPathInside, assertOutsideVault } = require('../../src/meetings/export-path');

test('recognizes the vault itself and its descendants as protected', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'onscreenly-vault-'));
  const child = path.join(root, 'exports');
  fs.mkdirSync(child);
  assert.equal(isPathInside(root, root), true);
  assert.equal(isPathInside(root, child), true);
  assert.equal(isPathInside(root, path.join(root, '..', 'outside')), false);
  assert.throws(() => assertOutsideVault(child, root), /outside your Obsidian vault/);
});

test('allows a separate export directory outside the vault', () => {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'onscreenly-paths-'));
  const vault = path.join(parent, 'vault');
  const exports = path.join(parent, 'meeting-exports');
  fs.mkdirSync(vault);
  fs.mkdirSync(exports);
  assert.equal(assertOutsideVault(exports, vault), path.resolve(exports));
});

test('checks an export file path, including a not-yet-created file', () => {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'onscreenly-vault-file-'));
  const vault = path.join(parent, 'vault');
  fs.mkdirSync(vault);
  assert.throws(() => assertOutsideVault(path.join(vault, 'meeting.md'), vault), /read-only/);
});


test('rejects an export path reached through a symlink into the vault', (t) => {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'onscreenly-vault-symlink-'));
  const vault = path.join(parent, 'vault');
  const link = path.join(parent, 'export-link');
  fs.mkdirSync(vault);
  try {
    fs.symlinkSync(vault, link, process.platform === 'win32' ? 'junction' : 'dir');
  } catch (error) {
    if (error && ['EPERM', 'EACCES', 'ENOSYS'].includes(error.code)) {
      t.skip('the current environment does not allow creating directory symlinks');
      return;
    }
    throw error;
  }
  assert.throws(() => assertOutsideVault(path.join(link, 'meeting.md'), vault), /read-only/);
});
