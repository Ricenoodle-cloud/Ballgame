const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { test } = require('node:test');
const { chromium, _electron } = require('playwright');
const { newProfile, decodeProfile, encodeProfile } = require('../src/storage/profile.ts');
const { ORIGINAL_LEVEL_IDS } = require('../src/levels/index.ts');
const { unlockAchievements } = require('../src/progression/achievements.ts');
const { settleRewards } = require('../src/economy/rewards.ts');

const output = path.resolve(__dirname, '../dist/customization');
const url = 'https://light-journey-customization.test/';
const key = 'light-journey-profile';
const binary = process.env.LIGHT_JOURNEY_ELECTRON_BINARY;

function migrationFixture() {
  const profile = newProfile();
  profile.progress.legacyClears = ORIGINAL_LEVEL_IDS.slice();
  const legacy = { ...JSON.parse(encodeProfile(profile)), version: 2 };
  const { profile: starting } = decodeProfile(JSON.stringify(legacy));
  const at = '2026-12-29T12:00:00.000Z';
  unlockAchievements(starting, at);
  starting.currency = settleRewards(starting, at);
  starting.tutorialSeen = true;
  starting.settings.quality = 'performance';
  return JSON.stringify({
    ...JSON.parse(encodeProfile(starting)), version: 3, cosmetics: { owned: [], equipped: null },
  });
}

test(`${binary ? 'Packaged Electron' : 'Chromium'} buys, previews, equips and plays with the same avatar`, { timeout: 300000 }, async t => {
  await fs.mkdir(output, { recursive: true });
  const mode = binary ? 'electron' : 'web';
  const build = await fs.readFile(path.resolve(__dirname, '../dist/web/index.html'));
  let browser;
  let desktop;
  let downloadedFile;
  let page;
  if (binary) {
    const userData = await fs.mkdtemp(path.join(output, '.electron-'));
    downloadedFile = path.join(userData, 'outfit.json');
    const args = ['--enable-unsafe-swiftshader', '--user-data-dir=' + userData];
    if (process.env.LIGHT_JOURNEY_ELECTRON_NO_SANDBOX === '1') args.push('--no-sandbox');
    desktop = await _electron.launch({ executablePath: binary, args, timeout: 30000 });
    t.after(() => desktop.close());
    await desktop.evaluate(({ session }, destination) => {
      session.defaultSession.on('will-download', (_event, item) => item.setSavePath(destination));
    }, downloadedFile);
    page = await desktop.firstWindow();
  } else {
    browser = await chromium.launch({ executablePath: process.env.LIGHT_JOURNEY_CHROMIUM_PATH,
      args: ['--enable-unsafe-swiftshader'] });
    t.after(() => browser.close());
    page = await browser.newPage({ viewport: { width: 1120, height: 760 }, reducedMotion: 'reduce' });
    await page.route(url, route => route.fulfill({ contentType: 'text/html', body: build }));
    await page.goto(url);
  }
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  const read = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
  const inspect = () => page.evaluate(() => window.__LIGHT__.appearance());
  const snapshot = name => page.screenshot({ path: path.join(output, mode + '-' + name + '.png') });
  const stage = page.locator('#appearance-stage canvas');
  const closeAppearance = () => page.locator('#appearance-back').click();
  const openAppearance = () => page.locator('#open-appearance').click();

  await page.evaluate(([key, save]) => localStorage.setItem(key, save), [key, migrationFixture()]);
  await page.reload();
  assert.equal((await inspect()).robe, 'f6f0df');
  const migration = await read();
  assert.equal(migration.version, 5);
  assert.deepEqual(migration.cosmetics, { owned: [], equipped: {}, useDefault: true });
  await openAppearance();
  await stage.waitFor({ state: 'visible' });
  const initial = await stage.screenshot();
  await page.locator('#appearance-right').click();
  assert.notDeepEqual(await stage.screenshot(), initial, 'camera rotation changes the actual 3D frame');
  await page.locator('[data-appearance="mist-weaver"]').click();
  assert.equal(await page.locator('#appearance-preview-label').textContent(), '试穿预览');
  assert.ok(await page.locator('#appearance-equip').isDisabled());
  assert.notDeepEqual(await stage.screenshot(), initial);
  assert.deepEqual((await read()).cosmetics.equipped, {});
  await closeAppearance();
  assert.equal(await stage.count(), 0, 'preview canvas is removed on exit');

  const outfit = { skin: 'mist-weaver', head: 'little-star', body: 'bud-brooch', trail: 'firefly-stream', halo: 'ripple-ring' };
  const category = { skin: 'skin', head: 'accessory', body: 'accessory', trail: 'trail', halo: 'halo' };
  await page.locator('#open-shop').click();
  for (const [slot, id] of Object.entries(outfit)) {
    await page.locator(`[data-category="${category[slot]}"]`).click();
    await page.locator(`[data-product="${id}"]`).click();
    await page.locator('#shop-buy').click();
    await page.locator('#shop-pay').click();
    await page.waitForFunction(() => document.querySelector('#shop-buy').dataset.status === 'owned');
  }
  await page.locator('#shop-back').click();
  const purchased = await read();
  assert.equal(purchased.currency.ledger.filter(entry => entry.source.kind === 'purchase').length, 5);
  assert.deepEqual(purchased.cosmetics.owned, Object.values(outfit));
  assert.deepEqual(purchased.cosmetics.equipped, {});
  await openAppearance();
  for (const [slot, id] of Object.entries(outfit)) {
    await page.locator(`[data-slot="${slot}"]`).click();
    const item = page.locator(`[data-appearance="${id}"]`);
    assert.match(await item.textContent(), /已拥有/);
    await item.click();
    await page.locator('#appearance-equip').click();
    assert.match(await item.textContent(), /已装备/);
  }
  assert.deepEqual((await read()).cosmetics.equipped, outfit);
  assert.deepEqual((await read()).currency, purchased.currency);
  await page.locator('#appearance-walk').click();
  assert.ok(await page.locator('.appearance-item').first().evaluate(button => button.clientWidth > 100));
  await snapshot('wardrobe');
  await closeAppearance();
  assert.equal(await stage.count(), 0);
  await page.locator('#start-new').click();
  const started = await inspect();
  assert.equal(started.robe, '6eb7a7');
  for (const object of ['head', 'body', 'halo']) assert.ok(started[object]);

  const point = await page.evaluate(() => window.__LIGHT__.project('a'));
  await page.mouse.click(point.x, point.y);
  await page.waitForFunction(() => window.__LIGHT__.appearance().particles > 0);
  const walking = await inspect();
  assert.ok(walking.particles <= 56);
  for (const object of ['head', 'body', 'halo']) {
    assert.notDeepEqual(walking[object], started[object]);
    assert.ok(Math.hypot(...walking[object].map((value, index) => value - walking.actor[index])) < 1.3);
  }
  await snapshot('game');
  await page.waitForFunction(() => window.__LIGHT__.game.player === 'a' && !window.__LIGHT__.game.moving);
  await page.waitForFunction(() => window.__LIGHT__.appearance().particles === 0);

  await page.locator('#game-map').click();
  await page.locator('[data-level="8"]').click();
  await page.locator('#map-play').click();
  assert.equal(await page.evaluate(() => window.__LIGHT__.game.index), 8);
  const later = await inspect();
  assert.equal(later.robe, started.robe);
  assert.deepEqual(later.equipped, outfit);
  await page.locator('#pause').click();
  await page.locator('#pause-menu [data-command="settings"]').click();
  await page.locator('#cosmetic-effects').uncheck();
  const disabled = await inspect();
  assert.ok(disabled.head && disabled.body);
  assert.equal(disabled.halo, undefined);
  assert.equal(disabled.particles, 0);
  await page.locator('#cosmetic-effects').check();
  assert.ok((await inspect()).halo);
  await page.reload();
  assert.deepEqual((await inspect()).equipped, outfit);
  await openAppearance();
  await page.locator('[data-appearance="mist-weaver"]').click();
  assert.ok(await page.locator('#appearance-equip').isDisabled());
  await page.locator('#appearance-remove').click();
  assert.equal((await inspect()).robe, 'f6f0df');
  await page.locator('[data-appearance="mist-weaver"]').click();
  await page.locator('#appearance-equip').click();
  await closeAppearance();

  await page.locator('[data-journal="profile"]:visible').click();
  let archive;
  if (desktop) {
    await page.locator('#export-profile').click();
    for (let i = 0; i < 100 && !archive; i++) {
      await new Promise(resolve => setTimeout(resolve, 100));
      try { archive = await fs.readFile(downloadedFile); } catch { /* download is pending */ }
    }
  } else {
    const download = page.waitForEvent('download');
    await page.locator('#export-profile').click();
    archive = await fs.readFile(await (await download).path());
  }
  assert.deepEqual(JSON.parse(archive).cosmetics.equipped, outfit);
  await page.locator('#journal-back').click();
  await openAppearance();
  await page.locator('#appearance-reset').click();
  assert.deepEqual((await inspect()).equipped, {});
  assert.equal((await read()).cosmetics.useDefault, true);
  assert.deepEqual((await read()).currency, purchased.currency);
  await closeAppearance();
  await page.locator('[data-journal="profile"]:visible').click();
  await page.locator('#profile-file').setInputFiles({ name: 'outfit.json', mimeType: 'application/json', buffer: archive });
  await page.locator('#confirm-import').click();
  assert.deepEqual((await read()).cosmetics.equipped, outfit);
  assert.equal((await inspect()).robe, '6eb7a7');

  if (browser) {
    await page.close();
    const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await phone.route(url, route => route.fulfill({ contentType: 'text/html', body: build }));
    await phone.goto(url);
    await phone.locator('#open-appearance').tap();
    await phone.locator('[data-slot="halo"]').tap();
    assert.ok(await phone.locator('#appearance').evaluate(section => section.scrollWidth <= section.clientWidth + 1));
    assert.ok(await phone.locator('.appearance-item').first().evaluate(button => button.clientWidth > 100));
    await phone.screenshot({ path: path.join(output, 'mobile-wardrobe.png') });
    await phone.close();
  }
  assert.deepEqual(errors, []);
  t.diagnostic('5 actual redemptions, 5 equipped visual slots, trail lifetime, two level scenes, refresh and a real JSON round trip');
});
