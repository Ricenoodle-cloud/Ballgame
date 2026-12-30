const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium, firefox } = require('playwright');
const { test } = require('node:test');

const file = path.resolve(process.env.LIGHT_JOURNEY_TEST_FILE ?? path.join(__dirname, '../dist/web/index.html'));
const output = path.resolve(__dirname, '../dist/release-qa');
const hosted = process.env.LIGHT_JOURNEY_RELEASE_URL;
const target = hosted ?? pathToFileURL(file).href;
const products = process.env.LIGHT_JOURNEY_FIREFOX === '1' ? [['Firefox', firefox, process.env.LIGHT_JOURNEY_FIREFOX_PATH]] :
  [['Chromium', chromium, process.env.LIGHT_JOURNEY_CHROMIUM_PATH]];
for (const [name, browserType, executablePath] of products) {
  test(`${name} plays the ${hosted ? 'published game' : 'physical HTML offline'} and restores progress`, { timeout: 110000 }, async t => {
    await fs.mkdir(output, { recursive: true });
    const browser = await browserType.launch({
      executablePath,
      headless: process.env.LIGHT_JOURNEY_HEADED !== '1',
      args: name === 'Chromium' ? ['--enable-unsafe-swiftshader'] : [],
    });
    t.after(() => browser.close());
    const context = await browser.newContext({ offline: !hosted, viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
    const requests = [];
    const errors = [];
    await context.route(/^https?:/, route => {
      const requested = route.request().url();
      if (hosted && new URL(requested).origin === new URL(hosted).origin) return route.continue();
      requests.push(requested);
      return route.abort();
    });
    const page = await context.newPage();
    if (!hosted && name === 'Chromium') {
      const protocol = await context.newCDPSession(page);
      await protocol.send('Network.overrideNetworkState', {
        offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0,
      });
    }
    page.on('pageerror', err => errors.push(err.message));
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
    const response = await page.goto(target);
    if (hosted) assert.equal(response.status(), 200);
    await page.waitForFunction(() => Boolean(window.__LIGHT__));
    assert.equal(await page.evaluate(() => navigator.onLine), Boolean(hosted));
    assert.equal(await page.evaluate(() => window.__LIGHT__.LEVELS.length), 20);
    assert.equal(await page.evaluate(() => window.__LIGHT__.revision), '160');
    await page.screenshot({ path: path.join(output, name + '-title.png') });
    await page.locator('#open-map').click();
    assert.equal(await page.locator('#map .map-node').count(), 20);
    await page.screenshot({ path: path.join(output, name + '-map.png') });
    await page.locator('#map-back').click();
    await page.waitForFunction(() => document.activeElement?.id === 'continue-game');
    await page.keyboard.press('Enter');
    await page.locator('#tutorial-skip').click();
    await page.keyboard.press('k');
    assert.equal(await page.locator('#keyboard-panel').isVisible(), true);
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.locator('#keyboard-marker').isVisible(), true);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#pause-menu').isVisible(), false);
    await page.keyboard.press('k');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__LIGHT__.game.player === 'a');
    await page.keyboard.press('k');
    const goal = await page.evaluate(() => window.__LIGHT__.project('g'));
    await page.mouse.click(goal.x, goal.y);
    await page.locator('#results[open]').waitFor();
    await page.locator('#next-level').click();
    await page.waitForFunction(() => window.__LIGHT__.game.index === 1);
    await page.reload();
    assert.match(await page.locator('#continue-label').innerText(), /02 \/ 断桥/);

    assert.deepEqual(requests, []);
    assert.deepEqual(errors, []);

    await context.close();
    const phone = await browser.newPage({ offline: !hosted, viewport: { width: 390, height: 844 }, hasTouch: name === 'Chromium' });
    await phone.goto(target);
    await phone.locator('#continue-game').waitFor();
    assert.equal(await phone.locator('#home').evaluate(screen => screen.scrollWidth <= screen.clientWidth + 1), true);
    await phone.screenshot({ path: path.join(output, name + '-phone.png') });
    await phone.close();
    t.diagnostic(`${hosted ? 'Public HTTPS' : 'Physical file://, navigator.onLine=false'}, no external requests, keyboard/pointer, completion, reload and phone layout`);
  });
}
