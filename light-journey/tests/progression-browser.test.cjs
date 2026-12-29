const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { test } = require('node:test');
const { chromium, _electron } = require('playwright');

const output = path.resolve(__dirname, '../dist/progression');
const electronBinary = process.env.LIGHT_JOURNEY_ELECTRON_BINARY;
const { setTimeout: delay } = require('node:timers/promises');
const url = 'https://light-journey-progression.test/';
const key = 'light-journey-profile';

async function play(page, node) {
  const point = await page.evaluate(node => window.__LIGHT__.project(node), node);
  await page.mouse.click(point.x, point.y);
  if (node === 'g') await page.locator('#results[open]').waitFor({ timeout: 35_000 });
  else await page.waitForFunction(node => {
    const game = window.__LIGHT__.game;
    return game.player === node && !game.moving;
  }, node);
}

async function openJournal(page, tab) {
  await page.locator(`[data-journal="${tab}"]:visible`).click();
}

async function readSave(page) {
  return page.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
}

test(`${electronBinary ? 'Electron' : 'Chromium'} records, grades, persists and transfers a played journey`, { timeout: 220_000 }, async t => {
  await fs.mkdir(output, { recursive: true });
  const mode = electronBinary ? 'electron' : 'web';
  const html = await fs.readFile(path.resolve(__dirname, '../dist/web/index.html'), 'utf8');
  let page;
  let electronApp;
  let browser;
  let downloadPath;
  if (electronBinary) {
    const userData = await fs.mkdtemp(path.join(output, '.electron-profile-'));
    downloadPath = path.join(userData, 'transfer.json');
    const args = ['--enable-unsafe-swiftshader', '--user-data-dir=' + userData];
    if (process.env.LIGHT_JOURNEY_ELECTRON_NO_SANDBOX === '1') args.push('--no-sandbox');
    electronApp = await _electron.launch({ executablePath: electronBinary, args, timeout: 30_000 });
    t.after(() => electronApp.close());
    await electronApp.evaluate(({ session }, target) => {
      session.defaultSession.on('will-download', (_event, item) => item.setSavePath(target));
    }, downloadPath);
    page = await electronApp.firstWindow();
  } else {
    browser = await chromium.launch({
      executablePath: process.env.LIGHT_JOURNEY_CHROMIUM_PATH || undefined,
      args: ['--enable-unsafe-swiftshader'],
    });
    t.after(() => browser.close());
    page = await browser.newPage({ viewport: { width: 960, height: 640 }, reducedMotion: 'reduce' });
    await page.route(url, route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: html }));
    await page.goto(url);
  }
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  const ledger = save => save.currency.ledger;
  const balance = save => ledger(save).reduce((sum, entry) => sum + entry.amount, 0);
  const clearCount = (save, level) => ledger(save).filter(entry => entry.source.kind === 'clear' && entry.source.levelId === level).length;
  const stars = (save, level) => ledger(save).filter(entry => entry.source.kind === 'star' && entry.source.levelId === level);

  await page.locator('#open-shop').click();
  assert.equal(await page.locator('#shop-categories [data-category]').count(), 5);
  assert.equal(await page.locator('#shop-balance').getAttribute('data-balance'), '0');
  await page.locator('[data-category="theme"]').click();
  await page.locator('#shop-buy').click();
  assert.match(await page.locator('#shop-notice').textContent(), /还差 260 光尘/);
  assert.equal(await page.locator('#shop-confirm').isVisible(), false);
  assert.deepEqual(ledger(await readSave(page)), []);
  await page.locator('#shop-back').click();
  await page.locator('#start-new').click();
  await page.locator('#tutorial-skip').click();
  await play(page, 'a');
  await play(page, 's');
  await play(page, 'g');
  assert.equal(await page.locator('#results-steps').textContent(), '6');
  assert.equal(await page.locator('#results-stars').textContent(), '★★☆');
  const initial = await readSave(page);
  const initialAward = initial.achievements['first-journey'];
  assert.match(initialAward, /^\d{4}-\d\d-/);
  assert.equal(initial.achievements['first-perfect'], undefined);
  assert.equal(initial.progress.runs.length, 1);
  assert.equal(clearCount(initial, 'first-light'), 1);
  assert.deepEqual(stars(initial, 'first-light').map(entry => entry.amount), [10, 10]);
  assert.equal(ledger(initial).find(entry => entry.id === 'clear:first-light').amount, 30);
  assert.equal(ledger(initial).find(entry => entry.id === 'achievement:first-journey').amount, 20);

  await page.locator('#replay-level').click();
  await play(page, 'g');
  assert.equal(await page.locator('#results-steps').textContent(), '4');
  assert.equal(await page.locator('#results-stars').textContent(), '★★★');
  const improved = await readSave(page);
  assert.equal(improved.progress.runs.length, 2);
  assert.equal(new Set(improved.progress.runs.map(run => run.id)).size, 2);
  assert.equal(improved.achievements['first-journey'], initialAward);
  assert.ok(improved.achievements['first-perfect']);
  assert.equal(clearCount(improved, 'first-light'), 1);
  assert.deepEqual(stars(improved, 'first-light').map(entry => entry.source.star), [1, 2, 3]);
  assert.equal(ledger(improved).filter(entry => entry.id === 'achievement:first-journey').length, 1);
  assert.equal(ledger(improved).find(entry => entry.id === 'achievement:first-perfect').amount, 20);

  await page.locator('#next-level').click();
  await page.waitForFunction(() => window.__LIGHT__.game.index === 1);
  const hub = await page.evaluate(() => window.__LIGHT__.project('h'));
  await page.mouse.click(hub.x, hub.y);
  await page.waitForFunction(() => window.__LIGHT__.game.states[0] === 1);
  assert.ok((await readSave(page)).achievements['touch-bridge']);
  await play(page, 'g');
  assert.equal(await page.locator('#results-steps').textContent(), '5');
  assert.equal(await page.locator('#results-stars').textContent(), '★★★');
  await page.locator('#results [data-command="home"]').click();
  const beforePurchase = await readSave(page);
  await page.locator('#open-shop').click();
  await page.locator('[data-category="accessory"]').click();
  await page.locator('[data-product="bud-brooch"]').click();
  await page.locator('#shop-buy').click();
  await page.locator('#shop-confirm [data-command="back"]').click();
  assert.deepEqual(ledger(await readSave(page)), ledger(beforePurchase));
  await page.locator('#shop-buy').click();
  await page.locator('#shop-pay').click();
  await page.waitForFunction(() => document.querySelector('#shop-buy').dataset.status === 'owned');
  const purchased = await readSave(page);
  assert.equal(balance(purchased), balance(beforePurchase) - 55);
  assert.equal(ledger(purchased).filter(entry => entry.id === 'purchase:bud-brooch').length, 1);
  assert.ok(await page.locator('#shop-buy').isDisabled());
  assert.match(await page.locator('#shop-notice').textContent(), /已收入收藏/);
  await page.locator('#shop-history summary').click();
  assert.match(await page.locator('[data-transaction="purchase:bud-brooch"]').textContent(), /芽光别针/);
  await page.screenshot({ path: path.join(output, mode + '-shop.png') });
  await page.reload();
  await page.locator('#open-shop').click();
  await page.locator('[data-category="accessory"]').click();
  await page.locator('[data-filter="owned"]').click();
  assert.equal(await page.locator('#shop-shelf [data-product]').count(), 1);
  assert.equal(await page.locator('#shop-buy').getAttribute('data-status'), 'owned');
  assert.equal(Number(await page.locator('#shop-balance').getAttribute('data-balance')), balance(purchased));
  assert.deepEqual(ledger(await readSave(page)), ledger(purchased));
  await page.locator('#shop-back').click();
  await openJournal(page, 'profile');
  const values = await page.locator('#profile-metrics dd').allTextContents();
  assert.deepEqual(values.slice(1, 5), ['2 / 20', '6', '0 / 4', '10%']);
  assert.ok((await readSave(page)).progress.lastPlayedAt);
  assert.match(await page.locator('#profile-last').textContent(), /断桥/);
  await page.locator('#player-name').fill('星间旅人');
  await page.locator('#name-form button').click();
  await page.screenshot({ path: path.join(output, mode + '-profile.png') });

  await openJournal(page, 'collection');
  assert.equal(await page.locator('.award-card').count(), 20);
  assert.ok(await page.locator('[data-achievement="first-perfect"][data-earned="true"]').isVisible());
  assert.match(await page.locator('[data-achievement="touch-lift"]').textContent(), /未解锁/);
  await page.screenshot({ path: path.join(output, mode + '-collection.png') });

  await openJournal(page, 'progress');
  await page.locator('[data-progress-level="first-light"]').click();
  assert.equal(await page.locator('#history-list li').count(), 2);
  assert.match(await page.locator('#history-list li').first().textContent(), /4 步/);
  await page.screenshot({ path: path.join(output, mode + '-progress.png') });

  await page.reload();
  await openJournal(page, 'profile');
  assert.equal(await page.locator('#player-name').inputValue(), '星间旅人');
  assert.deepEqual((await page.locator('#profile-metrics dd').allTextContents()).slice(1, 5), values.slice(1, 5));

  let exported;
  if (electronApp) {
    await page.locator('#export-profile').click();
    for (let i = 0; i < 100 && !exported; i++) {
      await delay(100);
      try { exported = JSON.parse(await fs.readFile(downloadPath, 'utf8')); } catch { /* Download is still settling. */ }
    }
  } else {
    const pending = page.waitForEvent('download');
    await page.locator('#export-profile').click();
    const download = await pending;
    assert.equal(download.suggestedFilename(), 'light-journey-profile.json');
    exported = JSON.parse(await fs.readFile(await download.path(), 'utf8'));
  }
  assert.equal(exported?.version, 5);
  assert.deepEqual(ledger(exported), ledger(purchased));
  assert.equal(exported.progress.runs.length, 3);
  assert.ok(exported.progress.totalPlayMs >= exported.progress.runs.reduce((ms, run) => ms + run.timeMs, 0));

  async function pick(body) {
    if (electronApp) {
      const file = path.join(path.dirname(downloadPath), 'import.json');
      await fs.writeFile(file, body);
      await page.locator('#profile-file').setInputFiles(file);
    } else {
      const chooser = page.waitForEvent('filechooser');
      await page.locator('#import-profile').click();
      await (await chooser).setFiles({ name: 'archive.json', mimeType: 'application/json', buffer: Buffer.from(body) });
    }
  }

  const duplicate = structuredClone(exported);
  duplicate.progress.runs.push(duplicate.progress.runs[0]);
  await pick(JSON.stringify(duplicate));
  await page.waitForFunction(() => document.querySelector('#profile-message').textContent.includes('无效'));
  assert.equal((await readSave(page)).progress.runs.length, 3);
  exported.player.displayName = '光路旅人';
  await pick(JSON.stringify(exported));
  await page.locator('#import-menu [data-command="back"]').click();
  assert.equal(await page.locator('#player-name').inputValue(), '星间旅人');
  await pick(JSON.stringify(exported));
  await page.locator('#confirm-import').click();
  assert.equal(await page.locator('#player-name').inputValue(), '光路旅人');
  const imported = await readSave(page);
  assert.deepEqual(imported.progress.runs, exported.progress.runs);
  assert.deepEqual(imported.achievements, exported.achievements);
  assert.deepEqual(ledger(imported), ledger(exported));
  assert.equal(balance(imported), balance(purchased));
  assert.deepEqual(errors, []);
  t.diagnostic(`3 real completions, 6 best stars, ${Object.keys(imported.achievements).length} achievements, one purchase, and one verified JSON transfer`);

  if (!electronApp) {
    await page.close();
    const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await phone.route(url, route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: html }));
    await phone.goto(url);
    await phone.locator('[data-journal="collection"]:visible').tap();
    await phone.locator('.award-card').last().scrollIntoViewIfNeeded();
    await phone.locator('[data-journal="progress"]:visible').tap();
    assert.ok(await phone.locator('#journal-progress').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    await phone.screenshot({ path: path.join(output, 'mobile-journal.png') });
    await phone.locator('#journal-back').tap();
    await phone.locator('#open-shop').tap();
    await phone.locator('[data-category="halo"]').tap();
    assert.ok(await phone.locator('#shop').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    await phone.screenshot({ path: path.join(output, 'mobile-shop.png') });
    await phone.close();
  }
});
