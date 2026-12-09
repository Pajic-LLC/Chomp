const fs=require('node:fs/promises');
const path=require('node:path');
const fingerprint = s => ({ size: s.size, mtimeMs: s.mtimeMs, ino: s.ino, dev: s.dev });
const unchanged = (s, before) => Object.keys(before).every(key => s[key] === before[key]);
const formatFor = file => path.extname(file).slice(1).toLowerCase().replace('jpeg', 'jpg');
function contained(parent, child) { const relative = path.relative(parent, child); return relative === '' || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative)); }
async function verifyFile(entry, snapshot = entry.snapshot) {
  const stat = await fs.lstat(entry.path);
  if (!stat.isFile() || stat.isSymbolicLink() || await fs.realpath(entry.path) !== entry.path || !unchanged(stat, snapshot)) throw new Error('Source changed since it was added. Clear the queue and add it again.');
  return stat;
}

module.exports={fingerprint,verifyFile,formatFor};
