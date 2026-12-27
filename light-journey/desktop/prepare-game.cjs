const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');

async function stageWebBuild() {
  const build = path.join(__dirname, '../dist/web');
  const target = path.join(__dirname, 'app');
  const entries = await fs.readdir(build);
  assert.deepEqual(entries, ['index.html'], 'The production build must be a self-contained HTML file');
  const html = await fs.readFile(path.join(build, 'index.html'), 'utf8');
  assert.ok(!/<script\b[^>]*\bsrc\s*=/i.test(html), 'The production HTML requires an external script');
  const targetPath = path.join(target, 'index.html');
  await fs.mkdir(target, { recursive: true });
  await fs.copyFile(path.join(build, 'index.html'), targetPath);
  console.log(`Staged the shared production build at ${targetPath}`);
}

stageWebBuild().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
