// @ts-check
// Path checks shared by manual export and automatic export. Resolve existing
// ancestors first so a symlink cannot quietly point an export into the vault.
const fs = require('fs');
const path = require('path');

function canonicalPath(value) {
  const absolute = path.resolve(value);
  let cursor = absolute;
  const missing = [];
  while (true) {
    try {
      const real = fs.realpathSync(cursor);
      return path.join(real, ...missing.reverse());
    } catch (_) {
      const parent = path.dirname(cursor);
      if (parent === cursor) return absolute;
      missing.push(path.basename(cursor));
      cursor = parent;
    }
  }
}

function isPathInside(root, candidate) {
  if (typeof root !== 'string' || !root || typeof candidate !== 'string' || !candidate) return false;
  const relative = path.relative(canonicalPath(root), canonicalPath(candidate));
  return relative === '' || (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative));
}

function assertOutsideVault(targetPath, vaultPath) {
  if (vaultPath && isPathInside(vaultPath, targetPath)) {
    throw new Error('Meeting exports must be saved outside your Obsidian vault. The vault stays read-only.');
  }
  return path.resolve(targetPath);
}

module.exports = { canonicalPath, isPathInside, assertOutsideVault };
