const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { test } = require('node:test');
const { chromium, _electron } = require('playwright');
const { LEVEL_IDS, ORIGINAL_LEVEL_IDS } = require('../src/levels/index.ts');
const { decodeProfile, encodeProfile, newProfile } = require('../src/storage/profile.ts');
const { buyProduct } = require('../src/shop/index.ts');
const { changeAppearance } = require('../src/character-customization/loadout.ts');
const { grade, RULES } = require('../src/progression/ratings.ts');
const { recordRun } = require('../src/progression/records.ts');
const { unlockAchievements } = require('../src/progression/achievements.ts');
const { settleRewards } = require('../src/economy/rewards.ts');
const routes = require('./expansion-routes.cjs');

const output = path.resolve(__dirname, '../dist/expansion');
const url = 'https://light-journey-expansion.test/';
const key = 'light-journey-profile';
const binary = process.env.LIGHT_JOURNEY_ELECTRON_BINARY;
const single = process.env.LIGHT_JOURNEY_EXPANSION_LEVEL;
const smoke = Boolean(binary && process.env.LIGHT_JOURNEY_ELECTRON_SMOKE === '1');
const selection = single ? [Number(single) - 1] : smoke ? [10, 16, 19] : null;
if (selection) assert.ok(selection.every(index => Number.isInteger(index) && index >= 10 && index < 20));
const at = '2026-12-29T12:00:00.000Z';
const timing = { timeout: 35_000, polling: 40 };

function legacyArchive() {
  const profile = newProfile();
  profile.progress.legacyClears = ORIGINAL_LEVEL_IDS.slice();
  const { profile: migrated } = decodeProfile(JSON.stringify({ ...JSON.parse(encodeProfile(profile)), version: 2 }));
  const result = buyProduct(migrated, 'mist-weaver', at, () => true);
  assert.equal(result.status, 'success');
  const start = result.profile;
  start.cosmetics = changeAppearance(start.cosmetics, start.currency, { equip: 'mist-weaver' });
  start.settings.quality = 'performance';
  start.tutorialSeen = true;
  const archive = JSON.parse(encodeProfile(start));
  archive.version = 4;
  delete archive.progress.crystals;
  return JSON.stringify(archive);
}

function checkpoint(index) {
  const { profile } = decodeProfile(legacyArchive());
  for (const [position, id] of LEVEL_IDS.entries()) {
    if (position < 10 || position >= index) continue;
    assert.ok(recordRun(profile, {
      id: position.toString(16).padStart(32, '0'), levelId: id, steps: RULES[id].optimal, timeMs: 40000, finishedAt: at,
    }));
    profile.progress.totalPlayMs += 40000;
    profile.progress.crystals[id] = at;
  }
  unlockAchievements(profile, at);
  profile.currency = settleRewards(profile, at);
  return encodeProfile(profile);
}

test(`${binary ? 'Packaged Electron' : 'Chromium'} ${selection ? 'solves expansion checkpoints ' + selection.map(index => index + 1).join(', ') : 'solves all ten expansion levels'} through player interaction`, { timeout: 900_000 }, async t => {
  await fs.mkdir(output, { recursive: true });
  const mode = binary ? 'electron' : 'web';
  const build = await fs.readFile(path.resolve(__dirname, '../dist/web/index.html'));
  let page;
  let browser;
  if (binary) {
    const userData = await fs.mkdtemp(path.join(output, '.electron-'));
    const args = ['--enable-unsafe-swiftshader', '--force-device-scale-factor=0.75', '--user-data-dir=' + userData];
    if (process.env.LIGHT_JOURNEY_ELECTRON_NO_SANDBOX === '1') args.push('--no-sandbox');
    const desktop = await _electron.launch({ executablePath: binary, args, timeout: 30_000 });
    t.after(() => desktop.close());
    page = await desktop.firstWindow();
  } else {
    browser = await chromium.launch({ executablePath: process.env.LIGHT_JOURNEY_CHROMIUM_PATH, args: ['--enable-unsafe-swiftshader'] });
    t.after(() => browser.close());
    page = await browser.newPage({ viewport: { width: 1080, height: 740 }, deviceScaleFactor: .8, reducedMotion: 'reduce' });
    await page.route(url, route => route.fulfill({ contentType: 'text/html', body: build }));
    await page.goto(url);
  }
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('requestfailed', request => errors.push(request.url()));
  await page.evaluate(([key, archive]) => localStorage.setItem(key, archive), [key, legacyArchive()]);
  await page.reload();
  const pathFor = name => path.join(output, mode + '-' + name + '.png');
  const read = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
  const openMap = () => page.locator('#open-map').click();
  assert.equal((await read()).version, 5);
  await openMap();
  assert.equal(await page.locator('.chapter-group').count(), 4);
  assert.equal(await page.locator('.map-node').count(), 20);
  await page.locator('[data-level="11"]').click();
  assert.ok(await page.locator('#map-play').isDisabled());
  await page.locator('[data-level="10"]').click();
  await page.locator('#map-play').click();

  async function use(id) {
    const sequence = await page.evaluate(id => {
      const { game } = window.__LIGHT__;
      const index = game.level.mechanisms.findIndex(item => item.id === id);
      const device = game.level.mechanisms[index];
      return { index, state: game.states[index], type: device.type, node: device.node };
    }, id);
    const selector = page.locator(`[data-control="${id}"]`);
    if (await selector.count()) await selector.click();
    else {
      const point = await page.evaluate(node => window.__LIGHT__.project(node), sequence.node);
      await page.mouse.click(point.x, point.y - (sequence.type === 'bridge' ? 4 : 0));
    }
    try {
      await page.waitForFunction(({ index, state }) => {
        const game = window.__LIGHT__.game;
        return !game.rotating && game.states[index] !== state;
      }, sequence, timing);
    } catch (error) {
      const state = await page.evaluate(() => {
        const { game } = window.__LIGHT__;
        return { index: game.index, player: game.player, error: game.lastError, states: game.states };
      });
      throw new Error(`did not operate ${id}: ${JSON.stringify(state)}`, { cause: error });
    }
  }

  async function move(to) {
    const { from, finale } = await page.evaluate(() => ({
      from: window.__LIGHT__.game.player, finale: window.__LIGHT__.game.level.finale,
    }));
    const point = await page.evaluate(id => window.__LIGHT__.project(id), to);
    const offset = to === 'g' && !finale ? -34 : 0;
    await page.mouse.click(point.x, point.y + offset);
    try {
      await page.waitForFunction(({ from, to }) => {
        const { game } = window.__LIGHT__;
        return !game.moving && (game.player === to || game.player !== from || game.lastError === 'blocked');
      }, { from, to }, timing);
      assert.equal(await page.evaluate(() => window.__LIGHT__.game.player), to);
    } catch (error) {
      const state = await page.evaluate(() => {
        const { game } = window.__LIGHT__;
        return { index: game.index, player: game.player, error: game.lastError, route: game.route };
      });
      throw new Error(`did not walk to ${to} at ${point.x}, ${point.y}: ${JSON.stringify(state)}`, { cause: error });
    }
  }

  async function play(path, stage) {
    for (const action of path.split(' ')) {
      if (action.startsWith('@')) await use(action.slice(1));
      else {
        if (action === 'g' && stage === 14) {
          await page.screenshot({ path: pathFor('prism-circuit') });
        }
        await move(action);
        if (action === 'g' && stage === 19) {
          await page.waitForFunction(() => window.__LIGHT__.game.clock >= 2.7, undefined, timing);
          await page.screenshot({ path: pathFor('finale-lit') });
        }
      }
    }
    await page.locator('#results[open]').waitFor({ timeout: timing.timeout });
  }

  for (const [i, { path: actions, steps }] of routes.entries()) {
    const index = i + 10;
    if (selection && !selection.includes(index)) continue;
    if (selection && index !== 10) {
      await page.evaluate(([key, save]) => localStorage.setItem(key, save), [key, checkpoint(index)]);
      await page.reload();
      await openMap();
      await page.locator(`[data-level="${index}"]`).click();
      await page.locator('#map-play').click();
    }
    const id = LEVEL_IDS[index];
    await page.waitForFunction(number => window.__LIGHT__.game.index === number, index, timing);
    assert.equal(await page.evaluate(() => window.__LIGHT__.appearance().robe), '6eb7a7');

    if (index === 16) {
      for (const action of ['a', 'h', 'a', 'p']) await move(action);
      await use('raft');
      await move('c');
      await page.waitForFunction(() => window.__LIGHT__.game.states[0] === 0 && !window.__LIGHT__.game.rotating, undefined, timing);
      await use('raft');
      await play('@m g');
      assert.equal(await page.locator('#results-steps').textContent(), String(steps + 1));
    } else {
      await play(actions, index);
      assert.equal(await page.locator('#results-steps').textContent(), String(steps));
    }
    const archive = await read();
    assert.ok(archive.progress.crystals[id]);
    assert.equal(archive.currency.ledger.filter(entry => entry.id === 'clear:' + id).length, 1);
    assert.equal(archive.currency.ledger.filter(entry => entry.id.startsWith('star:' + id + ':')).length,
      grade(id, index === 16 ? steps + 1 : steps));
    console.log(`stage ${index + 1} cleared, crystal collected, ${grade(id, index === 16 ? steps + 1 : steps)} stars`);

    if (index === 10) {
      await page.locator('#replay-level').click();
      await play('a @m g');
      assert.equal(await page.locator('#results-stars').textContent(), '★★★');
      const improved = await read();
      assert.equal(improved.currency.ledger.filter(entry => entry.id === 'clear:' + id).length, 1);
      assert.equal(improved.currency.ledger.filter(entry => entry.id.startsWith('star:' + id + ':')).length, 3);
      assert.equal(improved.progress.crystals[id], archive.progress.crystals[id]);
      await page.locator('#replay-level').click();
      await play('a @m g');
      assert.deepEqual((await read()).currency.ledger, improved.currency.ledger);
    }
    if (index === 14 || index === 19) {
      await page.screenshot({ path: path.join(output, mode + '-stage-' + (index + 1) + '.png') });
    }
    if (index < 19) {
      if (!selection) await page.locator('#next-level').click();
    } else {
      assert.equal(await page.locator('#results-title').textContent(), '光已归来');
      assert.equal(await page.locator('#results-progress').textContent(), '20 / 20');
      assert.ok(await page.locator('#replay-level').isVisible());
      assert.ok(await page.locator('#results [data-command="home"]').isVisible());
    }
  }
  const finale = await read();
  const lastLevel = selection?.at(-1) ?? 19;
  const awards = lastLevel === 19 ? ['prism-passage', 'light-engineer', 'twenty-lights'] : [];
  if (lastLevel === 19) awards.push('crystal-archive');
  for (const id of awards) {
    assert.ok(finale.achievements[id]);
    assert.equal(finale.currency.ledger.filter(entry => entry.id === 'achievement:' + id).length, 1);
  }
  assert.equal(Object.keys(finale.progress.crystals).length, lastLevel - 9);
  await page.reload();
  const restored = await read();
  assert.equal(restored.progress.lastLevelId, LEVEL_IDS[lastLevel]);
  assert.deepEqual(restored.progress.crystals, finale.progress.crystals);
  assert.deepEqual(restored.currency.ledger, finale.currency.ledger);
  assert.deepEqual(errors, []);
});
