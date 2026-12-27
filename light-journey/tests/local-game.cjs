const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const project = path.resolve(__dirname, '..');
const original = path.join(project, 'Light-Journey.html');
const version = '0.160.1';
const cdn = 'https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.min.js';

function readOriginal() {
  return fs.readFileSync(original, 'utf8');
}

function offlineHtml() {
  const packageRoot = path.dirname(path.dirname(require.resolve('three')));
  const metadata = JSON.parse(fs.readFileSync(path.join(packageRoot, 'package.json'), 'utf8'));
  assert.equal(metadata.version, version, 'Use the same Three.js version as the original game');
  const source = readOriginal();
  const externalScripts = [...source.matchAll(/<script\b([^>]*\bsrc="([^"]+)"[^>]*)>[\s\S]*?<\/script>/gi)];
  assert.deepEqual(externalScripts.map((match) => match[2]), [cdn]);
  const three = fs.readFileSync(path.join(packageRoot, 'build', 'three.min.js'), 'utf8');
  const license = fs.readFileSync(path.join(packageRoot, 'LICENSE'), 'utf8');
  const localScript = `<script>\n/*\n${license.replaceAll('*/', '* /')}\n*/\n${three.replace(/<\/script/gi, '<\\/script')}\n</script>`;
  return source.replace(externalScripts[0][0], () => localScript);
}

if (require.main === module) {
  const output = path.join(project, 'dist', 'Light-Journey-Offline.html');
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, offlineHtml());
  console.log(output);
}

module.exports = { offlineHtml, readOriginal, version };
