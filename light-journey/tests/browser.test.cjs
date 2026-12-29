const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { test } = require('node:test');
const { chromium } = require('playwright');
const { offlineHtml, version } = require('./local-game.cjs');
const levels = require('./levels.snapshot.json');
const original = process.env.LIGHT_JOURNEY_TEST_ORIGINAL === '1';
const softwareRun = process.env.LIGHT_JOURNEY_SOFTWARE_TEST === '1' && !original;
const runtimeOnly = process.env.LIGHT_JOURNEY_BROWSER_RUNTIME === '1' && !original;
const { encodeProfile, newProfile } = require('../src/storage/profile.ts');

const browserRoutes = [
  'g',
  '@r g',
  '@r g',
  'u @u g',
  'p g',
  '@r @q g',
  'p u @u @r g',
  'p e s @r g',
  'p a @r u @u q c @t g',
  'p a @r u @u q u @t g',
].map((route) => route.split(' '));

// The front bridge can cover the goal tile in the camera view. Aim at the lit arch there.
const goalArchOffset = new Map([[6, -43], [8, -43]]);

const artifacts = path.join(__dirname, '..', 'dist', 'regression');
const chapter = (index) => `${String(index + 1).padStart(2, '0')} / ${levels[index].name}`;
// Software rendering can stretch the animation clock on the longest walks.
const timings = { polling: 40, timeout: 25000 };

async function leaveTitle(page, start = '#continue-game') {
  if (original) return;
  await page.locator(start).click();
  if (await page.locator('#tutorial-menu').isVisible()) await page.locator('#tutorial-skip').click();
}

async function chooseLevel(page, index) {
  if (!original) await page.locator('#game-map').click();
  await page.locator(`[data-level="${index}"]`).click();
  if (!original) await page.locator('#map-play').click();
}

async function nextChapter(page) {
  if (!original) await page.locator('#next-level:visible').click();
}

async function open(page, url) {
  await page.goto(url);
  await verifyLoaded(page);
}

async function verifyLoaded(page) {
  await page.waitForFunction(() => Boolean(window.__LIGHT__), undefined, timings);
  assert.equal(await page.locator('canvas').count(), 1);
  assert.equal(await page.locator('#error').isVisible(), false);
}

async function verifyScene(page, index) {
  const level = levels[index];
  assert.equal(await page.locator('#chapter').textContent(), chapter(index));
  assert.equal(await page.locator('#narration').getAttribute('aria-label'), level.poem);
  assert.equal(await page.locator('#narration').textContent(), level.poem);
  assert.equal(await page.locator('#narration .letter').count(), Array.from(level.poem).length);
  const screenshot = await page.screenshot({
    path: path.join(artifacts, `level-${String(index + 1).padStart(2, '0')}.png`),
  });
  const palette = await page.evaluate(async (base64) => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(image.width * 0.12, image.height * 0.29,
      image.width * 0.76, image.height * 0.48).data;
    const colors = new Set();
    let scenePixels = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]];
      if (Math.abs(r - 232) + Math.abs(g - 233) + Math.abs(b - 231) > 25) {
        scenePixels++;
        colors.add((r >> 4) * 256 + (g >> 4) * 16 + (b >> 4));
      }
    }
    return { scenePixels, colors: colors.size };
  }, screenshot.toString('base64'));
  assert.ok(palette.scenePixels > 500 && palette.colors > 8, JSON.stringify(palette));
}

async function clickScene(page, node, yOffset = 0) {
  const point = await page.evaluate((id) => window.__LIGHT__.project(id), node);
  await page.mouse.click(point.x, point.y + yOffset);
}

async function act(page, index, action) {
  const level = levels[index];
  if (!action.startsWith('@')) {
    const offset = action === 'g' ? goalArchOffset.get(index) : undefined;
    await clickScene(page, action, offset);
    try {
      await page.waitForFunction((node) => {
        const { game } = window.__LIGHT__;
        return game.player === node && !game.moving && (node !== 'g' || game.complete);
      }, action, timings);
    } catch (error) {
      const state = await page.evaluate(() => {
        const { game } = window.__LIGHT__;
        return { player: game.player, route: game.route, states: game.states, error: game.lastError };
      });
      throw new Error(`${chapter(index)} clicked node ${action}: ${JSON.stringify(state)}`, { cause: error });
    }
    return;
  }
  const device = level.mechanisms.findIndex((mechanism) => mechanism.id === action.slice(1));
  const mechanism = level.mechanisms[device];
  const current = await page.evaluate((i) => window.__LIGHT__.game.states[i], device);
  const before = await page.evaluate((id) => window.__LIGHT__.project(id), mechanism.node);
  await clickScene(page, mechanism.node);
  await page.waitForFunction(({ device, current }) => {
    const { game } = window.__LIGHT__;
    return !game.rotating && game.states[device] !== current;
  }, { device, current }, timings).catch((error) => {
    throw new Error(`${chapter(index)} did not switch ${action}`, { cause: error });
  });
  if (mechanism.type === 'lift') {
    const after = await page.evaluate((id) => window.__LIGHT__.project(id), mechanism.node);
    const upward = before.y - after.y;
    assert.ok(current === 0 ? upward > 20 : upward < -20, `Lift projection moved ${upward}px upward`);
  }
}

async function sampleSignal(page, ms) {
  return page.evaluate(async (duration) => {
    const { audio } = window.__LIGHT__;
    const analyser = audio.ctx.createAnalyser();
    analyser.fftSize = 2048;
    audio.master.connect(analyser);
    const data = new Float32Array(analyser.fftSize);
    let peak = 0;
    try {
      const until = performance.now() + duration;
      do {
        analyser.getFloatTimeDomainData(data);
        const rms = Math.sqrt(data.reduce((sum, value) => sum + value * value, 0) / data.length);
        peak = Math.max(peak, rms);
        await new Promise((resolve) => setTimeout(resolve, 30));
      } while (performance.now() < until);
      return peak;
    } finally {
      audio.master.disconnect(analyser);
    }
  }, ms);
}

test(`Chromium replays the ${original ? 'original' : 'modular'} game with local Three.js`, { timeout: 600000 }, async (t) => {
  const html = original ? offlineHtml() : await fs.readFile(path.join(__dirname, '../dist/web/index.html'), 'utf8');
  const scripts = [...html.matchAll(/<script\b[^>]*\bsrc\s*=/gi)];
  assert.equal(scripts.length, 0, 'Offline fixture must contain no external script tags');
  await fs.mkdir(artifacts, { recursive: true });

  const server = http.createServer((req, res) => {
    if (req.url === '/favicon.ico') return res.writeHead(204).end();
    if (req.url !== '/') return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html);
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));

  const browser = await chromium.launch({
    executablePath: process.env.LIGHT_JOURNEY_CHROMIUM_PATH || undefined,
    args: ['--enable-unsafe-swiftshader'],
  });
  t.after(() => browser.close());
  t.diagnostic(`Chromium ${browser.version()}, Three.js npm package ${version}`);

  const url = `http://127.0.0.1:${server.address().port}/`;
  const issues = [];
  let documents = 0;
  async function newPage(options) {
    const context = await browser.newContext({
      viewport: { width: 960, height: 640 }, reducedMotion: 'reduce',
      deviceScaleFactor: softwareRun ? .7 : 1, ...options,
    });
    t.after(() => context.close().catch(() => {}));
    await context.route('**/*', (route) => {
      if (new URL(route.request().url()).origin === new URL(url).origin) return route.continue();
      issues.push(`External request: ${route.request().url()}`);
      return route.abort();
    });

    if (softwareRun) {
      const profile = newProfile();
      profile.settings.quality = 'performance';
      await context.addInitScript(save => {
        if (location.protocol === 'http:' && !localStorage.getItem('light-journey-profile')) {
          localStorage.setItem('light-journey-profile', save);
        }
      }, encodeProfile(profile));
    }
    const page = await context.newPage();
    page.on('pageerror', (error) => issues.push(`Uncaught: ${error.message}`));
    page.on('console', (message) => {
      if (message.type() === 'error') issues.push(`Console: ${message.text()}`);
    });
    page.on('requestfailed', (request) => issues.push(`Request failed: ${request.url()} ${request.failure()?.errorText}`));
    page.on('response', (response) => {
      if (response.status() >= 400) issues.push(`HTTP ${response.status()}: ${response.url()}`);
      if (response.url() === url && response.status() === 200) documents++;
    });
    return page;
  }

  const page = await newPage();
  await open(page, url);
  await t.test('loads exactly Three.js r160 and shows every map button', async () => {
    assert.equal(await page.evaluate(() => window.__LIGHT__.revision ?? window.THREE?.REVISION), '160');
    if (original) assert.equal(await page.locator('#dots button').count(), levels.length);
    else {
      await page.locator('#open-map').click();
      assert.equal(await page.locator('#map .map-node').count(), 20);
      assert.equal(await page.locator('[data-status="available"]').count(), 1);
      assert.equal(await page.locator('[data-status="locked"]').count(), 19);
      await page.locator('[data-level="9"]').click();
      assert.equal(await page.locator('#map-play').isDisabled(), true);
      await page.locator('#map-back').click();
    }
  });

  await leaveTitle(page);
  if (runtimeOnly) {
    await act(page, 0, 'g');
    await nextChapter(page);
    await page.waitForFunction(() => window.__LIGHT__.game.index === 1, undefined, timings);
  }
  const effects = await page.evaluateHandle(() => {
    const { audio } = window.__LIGHT__;
    const observed = new Set();
    const play = audio.play;
    audio.play = function (effect) {
      observed.add(effect);
      return play.call(this, effect);
    };
    return observed;
  });

  for (const [index, level] of levels.entries()) {
    await t.test(`chapter ${index + 1} ${level.name}: poem, rendered frame, actual clicks and completion`, { skip: runtimeOnly }, async () => {
      if ((await page.locator('#chapter').textContent()) !== chapter(index)) {
        await chooseLevel(page, index);
      }
      await verifyScene(page, index);
      for (const action of browserRoutes[index]) await act(page, index, action);
      if (index < levels.length - 1) {
        await nextChapter(page);
        await page.waitForFunction((next) => document.querySelector('#chapter').textContent === next,
          chapter(index + 1), timings);
        assert.equal(await page.evaluate(() => window.__LIGHT__.game.player), 's');
      } else {
        if (original) await page.waitForFunction(() => window.__LIGHT__.game.finished, undefined, timings);
        else {
          await page.locator('#results[open]').waitFor(timings);
          assert.ok(await page.locator('#next-level').isVisible());
        }
        assert.equal(await page.locator('#chapter').textContent(), '10 / 光已归来');
      }
    });
  }

  await t.test('real playthrough invokes each expected movement, mechanism and completion effect', { skip: runtimeOnly }, async () => {
    const observed = await effects.evaluate((set) => [...set]);
    for (const name of ['click', 'settle', 'step', 'turn', 'plate', 'win']) {
      assert.ok(observed.includes(name), `Expected playback of ${name}; heard events: ${observed.join(', ')}`);
    }
  });
  await effects.dispose();

  await t.test('selects, restarts and restores the selected or advanced chapter', { skip: runtimeOnly }, async () => {
    if (!original) {
      await page.locator('#results [data-command="map"]').click();
      assert.equal(await page.locator('[data-status="completed"]').count(), 10);
      await page.locator('[data-level="4"]').click();
      await page.locator('#map-play').click();
    } else await chooseLevel(page, 4);
    assert.equal(await page.locator('#chapter').textContent(), chapter(4));
    await act(page, 4, 'p');
    assert.deepEqual(await page.evaluate(() => window.__LIGHT__.game.states), [1]);
    await page.locator('#restart').click();
    if (!original) {
      await page.locator('#restart-menu [data-command="back"]').click();
      assert.deepEqual(await page.evaluate(() => window.__LIGHT__.game.states), [1]);
      await page.locator('#restart').click();
      await page.locator('#confirm-restart').click();
    }
    assert.deepEqual(await page.evaluate(() => ({
      node: window.__LIGHT__.game.player,
      states: window.__LIGHT__.game.states,
      collected: [...window.__LIGHT__.game.collected],
    })), { node: 's', states: [0], collected: [] });
    await page.reload();
    await page.waitForFunction(() => Boolean(window.__LIGHT__), undefined, timings);
    await leaveTitle(page);
    assert.equal(await page.locator('#chapter').textContent(), chapter(4));
    await chooseLevel(page, 0);
    await act(page, 0, 'g');
    await nextChapter(page);
    await page.waitForFunction(() => window.__LIGHT__.game.index === 1, undefined, timings);
    await page.reload();
    await page.waitForFunction(() => Boolean(window.__LIGHT__), undefined, timings);
    await leaveTitle(page);
    assert.equal(await page.locator('#chapter').textContent(), chapter(1));
  });

  await t.test('renders the poem animation and a visibly different bridge after rotating', { skip: runtimeOnly }, async (effectTest) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const poemAnimations = await page.locator('#narration').evaluate((poem) => [
      getComputedStyle(poem).animationName,
      getComputedStyle(poem.firstElementChild).animationName,
    ]);
    assert.deepEqual(poemAnimations, ['poem-enter', 'letter-drift']);
    const point = await page.evaluate(() => window.__LIGHT__.project('h'));
    const clip = { x: Math.round(point.x) - 80, y: Math.round(point.y) - 65, width: 160, height: 130 };
    const before = await page.screenshot({ clip, path: path.join(artifacts, 'bridge-before.png') });
    await act(page, 1, '@r');
    const after = await page.screenshot({ clip, path: path.join(artifacts, 'bridge-after.png') });
    const changed = await page.evaluate(async ({ captures, width, height }) => {
      const canvas = document.createElement('canvas');
      Object.assign(canvas, { width, height });
      const context = canvas.getContext('2d');
      const frames = await Promise.all(captures.map(async (capture) => {
        const image = new Image();
        image.src = `data:image/png;base64,${capture}`;
        await image.decode();
        context.clearRect(0, 0, width, height);
        context.drawImage(image, 0, 0);
        return context.getImageData(0, 0, width, height).data;
      }));
      let changedPixels = 0;
      for (let i = 0; i < frames[0].length; i += 4) {
        const difference = Math.abs(frames[0][i] - frames[1][i]) +
          Math.abs(frames[0][i + 1] - frames[1][i + 1]) + Math.abs(frames[0][i + 2] - frames[1][i + 2]);
        if (difference > 36) changedPixels++;
      }
      return changedPixels;
    }, { captures: [before.toString('base64'), after.toString('base64')], width: clip.width, height: clip.height });
    assert.ok(changed > 350, `Bridge region changed by only ${changed} pixels`);
    effectTest.diagnostic(`Bridge changed ${changed} rendered pixels`);
  });

  await t.test('starts and plays the standalone HTML with Chromium offline', async () => {
    const offline = await newPage({ offline: true });
    try {
      await offline.setContent(html);
      await verifyLoaded(offline);
      assert.equal(await offline.evaluate(() => navigator.onLine), false);
      await leaveTitle(offline);
      await act(offline, 0, 'g');
      await nextChapter(offline);
      await offline.waitForFunction(() => window.__LIGHT__.game.index === 1, undefined, timings);
    } finally {
      await offline.close();
    }
  });

  if (!original) {
    await t.test('pause freezes movement, game timer and an in-flight mechanism', async () => {
      await chooseLevel(page, 0);
      await clickScene(page, 'g');
      await page.locator('#pause').click();
      const snapshot = () => page.evaluate(() => {
        const { game, elapsed } = window.__LIGHT__;
        return { player: game.player, moving: game.moving, route: [...game.route], elapsed, clock: game.clock, rotating: game.rotating };
      });
      const paused = await snapshot();
      assert.equal(paused.moving, true);
      await page.waitForTimeout(650);
      assert.deepEqual(await snapshot(), paused);
      await page.locator('#resume').click();
      await page.waitForFunction(() => window.__LIGHT__.elapsed > 0.15, undefined, timings);
      await chooseLevel(page, 1);
      await clickScene(page, 'h');
      await page.keyboard.press('Escape');
      await page.locator('#pause-menu[open]').waitFor();
      const bridge = await snapshot();
      assert.ok(bridge.rotating);
      await page.waitForTimeout(600);
      assert.deepEqual(await snapshot(), bridge);
      await page.locator('#resume').click();
      await page.waitForFunction(() => window.__LIGHT__.game.states[0] === 1, undefined, timings);
    });
  }

  await page.close();
  await t.test('pointer gesture unlocks music, error sound plays with music off, and master mute silences both', async (audioTest) => {
    const audioPage = await newPage();
    await open(audioPage, url);
    await leaveTitle(audioPage);
    await audioPage.locator('canvas').click({ position: { x: 25, y: 180 } });
    await audioPage.waitForFunction(() => window.__LIGHT__.audio.ctx?.state === 'running', undefined, timings);
    // Let the error sound and its possible scheduling overlap decay before measuring music.
    await audioPage.waitForTimeout(450);
    const musicRms = await sampleSignal(audioPage, 1000);
    assert.ok(musicRms > 0.0001, `Music RMS ${musicRms}`);
    assert.equal(await audioPage.evaluate(() => window.__LIGHT__.audio.lastError), null);
    await audioPage.locator('#music').click();
    assert.equal(await audioPage.locator('#music').getAttribute('aria-pressed'), 'true');
    await audioPage.waitForTimeout(3500);
    const musicOffRms = await sampleSignal(audioPage, 450);
    assert.ok(musicOffRms < 0.0001, `Music disabled RMS ${musicOffRms}`);
    await audioPage.mouse.click(25, 180);
    const sfxRms = await sampleSignal(audioPage, 300);
    assert.ok(sfxRms > 0.0001, `SFX RMS ${sfxRms}`);
    await audioPage.locator('#sound').click();
    assert.equal(await audioPage.locator('#sound').getAttribute('aria-pressed'), 'true');
    await audioPage.locator('#music').click();
    await audioPage.mouse.click(25, 180);
    await audioPage.waitForTimeout(500);
    const mutedRms = await sampleSignal(audioPage, 550);
    assert.ok(mutedRms < 0.0001, `Master muted RMS ${mutedRms}`);
    await audioPage.locator('#sound').click();
    assert.equal(await audioPage.locator('#sound').getAttribute('aria-pressed'), 'false');
    const restoredRms = await sampleSignal(audioPage, 1000);
    assert.ok(restoredRms > 0.0001, `Restored audio RMS ${restoredRms}`);
    if (!original) {
      const waitAudioClock = async delta => {
        const target = await audioPage.evaluate(delta => window.__LIGHT__.audio.ctx.currentTime + delta, delta);
        await audioPage.waitForFunction(target => window.__LIGHT__.audio.ctx.currentTime >= target, target, timings);
      };
      await audioPage.locator('#pause').click();
      await audioPage.locator('#pause-menu [data-command="settings"]').click();
      await audioPage.locator('#music-volume').fill('0');
      assert.equal(await audioPage.locator('#music-volume').inputValue(), '0');
      await audioPage.locator('#settings-menu [data-command="back"]').click();
      await audioPage.locator('#resume').click();
      await waitAudioClock(.25);
      const isolatedSilence = await sampleSignal(audioPage, 350);
      assert.ok(isolatedSilence < 0.0001, `Music slider at zero: ${isolatedSilence}`);
      await audioPage.mouse.click(25, 180);
      const isolatedSfx = await sampleSignal(audioPage, 250);
      assert.ok(isolatedSfx > 0.0001, `SFX still audible: ${isolatedSfx}`);
      await audioPage.locator('#pause').click();
      await audioPage.locator('#pause-menu [data-command="settings"]').click();
      await audioPage.locator('#sfx-volume').fill('0');
      assert.equal(await audioPage.locator('#sfx-volume').inputValue(), '0');
      await audioPage.locator('#settings-menu [data-command="back"]').click();
      await audioPage.locator('#resume').click();
      await waitAudioClock(.25);
      await audioPage.mouse.click(25, 180);
      const isolatedMute = await sampleSignal(audioPage, 250);
      assert.ok(isolatedMute < 0.0001, `SFX slider at zero: ${isolatedMute}`);
      audioTest.diagnostic(JSON.stringify({ isolatedSilence, isolatedSfx, isolatedMute }));
    }
    audioTest.diagnostic(JSON.stringify({ musicRms, musicOffRms, sfxRms, mutedRms, restoredRms }));
  });

  await t.test('all documents load without external requests, console errors, or failed resources', () => {
    assert.ok(documents > 0, 'The network observer must see the game document load');
    assert.deepEqual(issues, []);
  });
});
