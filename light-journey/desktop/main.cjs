const { app, BrowserWindow, session } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { pathToFileURL } = require('node:url');

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

const reportPrefix = '--audio-self-test=';
const testPath = process.argv.find(argument => argument.startsWith(reportPrefix))?.slice(reportPrefix.length);
const blockedRequests = [];

function writeReport(result) {
  fs.writeFileSync(testPath, JSON.stringify(result, null, 2));
  app.exit(result.pass ? 0 : 1);
}

async function verifyAudio(win, entry, consoleErrors) {
  try {
    const result = await win.webContents.executeJavaScript(`(async () => {
      const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
      for (let tries = 0; tries < 40 && !window.__LIGHT__; tries++) await wait(50);
      const { audio, music, revision, LEVELS, game } = window.__LIGHT__;
      await audio.unlock();
      const analyser = audio.ctx.createAnalyser();
      analyser.fftSize = 2048;
      audio.master.connect(analyser);
      const data = new Float32Array(analyser.fftSize);
      async function peak(milliseconds) {
        let max = 0;
        for (let i = 0; i < milliseconds / 50; i++) {
          await wait(50);
          analyser.getFloatTimeDomainData(data);
          max = Math.max(max, Math.sqrt(data.reduce((sum, value) => sum + value * value, 0) / data.length));
        }
        return max;
      }
      const canvas = document.querySelector('canvas');
      const chapter = document.querySelector('#chapter').textContent;
      const launchPlayer = game.player;
      const openedIndex = game.index;
      document.querySelector('#continue-game').click();
      if (document.querySelector('#tutorial-menu').open) document.querySelector('#tutorial-skip').click();
      document.querySelector('#game-map').click();
      const map = document.querySelector('#map');
      const chapterButton = map.querySelector('[data-level="' + openedIndex + '"]');
      chapterButton.click();
      const mapOpened = !map.hidden && map.querySelectorAll('[data-level]').length === LEVELS.length;
      document.querySelector('#map-play').click();
      const selectionWorked = mapOpened && game.index === openedIndex && game.player === 's';
      music.set(true);
      music.schedule();
      const pianoRms = await peak(1600);
      music.set(false);
      await wait(3500);
      audio.play('win');
      const sfxRms = await peak(650);
      audio.enabled = false;
      audio.master.gain.setTargetAtTime(0, audio.ctx.currentTime, .03);
      audio.play('turn');
      await wait(350);
      const mutedRms = await peak(550);
      audio.master.disconnect(analyser);
      return {
        revision, chapters: LEVELS.length, chapter, player: launchPlayer, selectionWorked,
        canvas: Boolean(canvas?.width && canvas?.height),
        state: audio.ctx.state, pianoRms, sfxRms, mutedRms, lastError: audio.lastError
      };
    })()`);
    const sameEntry = win.webContents.getURL().split('?')[0] === pathToFileURL(entry).href;
    writeReport({
      ...result,
      electron: process.versions.electron,
      entry,
      sameEntry,
      sha256: createHash('sha256').update(fs.readFileSync(entry)).digest('hex'),
      blockedRequests,
      consoleErrors,
      pass: sameEntry && result.revision === '160' && result.chapters === 20 && result.canvas &&
        result.selectionWorked && result.player === 's' && result.state === 'running' &&
        result.pianoRms > .0001 && result.sfxRms > .0001 && result.mutedRms < .0001 &&
        blockedRequests.length === 0 && consoleErrors.length === 0,
    });
  } catch (error) {
    writeReport({ pass: false, error: String(error), blockedRequests, consoleErrors });
  }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280, height: 850, minWidth: 700, minHeight: 600,
    backgroundColor: '#e8e9e7', autoHideMenuBar: true, title: '光的旅程',
    webPreferences: {
      autoplayPolicy: 'no-user-gesture-required', contextIsolation: true, nodeIntegration: false, sandbox: true,
    },
  });
  const entry = app.isPackaged
    ? path.join(__dirname, 'app/index.html')
    : path.resolve(__dirname, '../dist/web/index.html');
  win.setMenu(null);
  win.webContents.setAudioMuted(false);
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', event => event.preventDefault());
  if (testPath) {
    const errors = [];
    win.webContents.on('console-message', event => {
      if (event.level === 'error') errors.push(event.message);
    });
    win.webContents.once('did-finish-load', () => void verifyAudio(win, entry, errors));
  }
  win.loadFile(entry, { query: { desktop: '1' } }).catch(error => {
    if (testPath) writeReport({ pass: false, error: String(error), entry });
    else console.error('Unable to load the Light Journey production build', error);
  });
}

app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] },
    ({ url }, callback) => {
      if (testPath) blockedRequests.push(url);
      callback({ cancel: true });
    });
  createWindow();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
