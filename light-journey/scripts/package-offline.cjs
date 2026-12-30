const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');

const release = path.resolve(__dirname, '../release');
const web = path.resolve(__dirname, '../dist/web');
assert.deepEqual(fs.readdirSync(web), ['index.html'], 'Offline packaging requires the single-file production build');
const html = fs.readFileSync(path.join(web, 'index.html'));
assert.doesNotMatch(html.toString(), /<(?:script|img|link)\b[^>]*\b(?:src|href)=["']https?:\/\//i);

fs.mkdirSync(release, { recursive: true });
const stage = fs.mkdtempSync(path.join(release, '.offline-'));
const game = path.join(stage, 'Light-Journey-Offline');
const output = path.join(release, 'Light-Journey-Offline.zip');
const temporaryZip = path.join(stage, 'light-journey.zip');
fs.mkdirSync(game);
fs.writeFileSync(path.join(game, 'index.html'), html);
fs.writeFileSync(path.join(game, 'Play-Windows.cmd'), '@echo off\r\nstart "" "%~dp0index.html"\r\n');
fs.copyFileSync(path.resolve(__dirname, '../node_modules/three/LICENSE'), path.join(game, 'Three.js-LICENSE.txt'));
fs.copyFileSync(path.resolve(__dirname, '../docs/PLAY.md'), path.join(game, '游戏操作说明.md'));
fs.writeFileSync(path.join(game, 'README.txt'), [
  '光的旅程 · 完整离线版', '',
  '先解压整个文件夹。Windows 双击 Play-Windows.cmd，其他系统用支持 WebGL 的浏览器打开 index.html。',
  '游戏资源已全部打包。首次点击后播放音乐。按 K 打开键盘选点，Esc 暂停，触屏可直接点击。',
  '用同一个浏览器从同一路径开游戏，以保留浏览器本地存档。',
  '可以从「我的档案」导出 JSON，再从网页版、离线版或桌面版导入。',
  '操作详见「游戏操作说明.md」。', '',
].join('\r\n'));
if (process.platform === 'win32') {
  const quote = value => "'" + value.replaceAll("'", "''") + "'";
  execFileSync('powershell.exe', ['-NoProfile', '-Command', 'Compress-Archive -LiteralPath ' + quote(game) + ' -DestinationPath ' + quote(temporaryZip)]);
} else {
  execFileSync('zip', ['-qr', temporaryZip, path.basename(game)], { cwd: stage });
}
fs.renameSync(temporaryZip, output);
fs.rmSync(stage, { recursive: true, force: true });
const checksum = createHash('sha256').update(fs.readFileSync(output)).digest('hex');
fs.writeFileSync(output + '.sha256', checksum + '  ' + path.basename(output) + '\n');
console.log(output);
