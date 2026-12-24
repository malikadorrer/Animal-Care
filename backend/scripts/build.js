const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..', '..');
const scripts = [
  ...fs.readdirSync(path.join(root, 'backend')).filter(name => name.endsWith('.js')).map(name => 'backend/' + name),
  ...fs.readdirSync(__dirname).filter(name => name.endsWith('.js')).map(name => 'backend/scripts/' + name),
  'frontend/app.js',
  'frontend/admin.js'
];
const requiredFiles = [
  'frontend/index.html',
  'frontend/admin.html',
  'frontend/styles.css',
  'frontend/admin.css'
];

for (const relativePath of [...scripts, ...requiredFiles]) {
  const absolutePath = path.join(root, relativePath);
  if (!fs.existsSync(absolutePath)) {
    console.error(`Build check failed: missing ${relativePath}`);
    process.exitCode = 1;
    continue;
  }
  if (relativePath.endsWith('.js')) {
    const result = spawnSync(process.execPath, ['--check', absolutePath], { stdio: 'inherit' });
    if (result.status !== 0) process.exitCode = result.status || 1;
  }
}

const seedPath = path.join(root, 'database', 'seed.sql');
const seed = fs.existsSync(seedPath) ? fs.readFileSync(seedPath, 'utf8') : '';
const images = [...new Set(seed.match(/assets\/products\/[^']+/g) || [])];
if (images.length < 40) {
  console.error(`Build check failed: expected at least 40 product image paths in seed.sql, found ${images.length}.`);
  process.exitCode = 1;
}
for (const image of images) {
  if (!fs.existsSync(path.join(root, 'frontend', image))) {
    console.error(`Build check failed: missing frontend/${image}`);
    process.exitCode = 1;
  }
}

for (const file of requiredFiles) {
  const content = fs.readFileSync(path.join(root, file), 'utf8');
  for (const [,ref] of content.matchAll(/(?:src=|href=|url\()["']?([^"')#?\s>]+)/g)) {
    if (!/^(?:https?:|data:)/.test(ref) && !fs.existsSync(path.join(root, 'frontend', ref))) {
      console.error('Missing local file:', file, ref);
      process.exitCode = 1;
    }
  }
}
if (process.exitCode) process.exit(process.exitCode);
console.log(`Build checks passed: ${scripts.length} JavaScript files, ${requiredFiles.length} page assets, ${images.length} product images.`);
