const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium, firefox } = require('playwright');
const { test } = require('node:test');

const file = path.resolve(process.env.LIGHT_JOURNEY_TEST_FILE ?? path.join(__dirname, '../dist/web/index.html'));
const output = path.resolve(__dirname, '../dist/release-qa');
const products = process.env.LIGHT_JOURNEY_FIREFOX_PATH ? [['Firefox', firefox, process.env.LIGHT_JOURNEY_FIREFOX_PATH]] :
  [['Chromium', chromium, process.env.LIGHT_JOURNEY_CHROMIUM_PATH]];
for (const [name, browserType, executablePath] of products) {
  test(`${name} plays the physical HTML with the browser offline and restores its progress`, { timeout: 110000 }, async t => {
    await fs.mkdir(output, { recursive: true });
    const browser = await browserType.launch({ executablePath, args: name === 'Chromium' ? ['--enable-unsafe-swiftshader'] : [] });
    t.after(() => browser.close());
    const context = await browser.newContext({ offline: true, viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
    const requests = [];
    const errors = [];
    await context.route(/^https?:/, route => { requests.push(route.request().url()); return route.abort(); });
    const page = await context.newPage();
    page.on('pageerror', err => errors.push(err.message));
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
    await page.goto(pathToFileURL(file).href);
    await page.waitForFunction(() => Boolean(window.__LIGHT__));
    assert.equal(await page.evaluate(() => navigator.onLine), false);
    assert.equal(await page.evaluate(() => window.__LIGHT__.LEVELS.length), 20);
    assert.equal(await page.evaluate(() => window.__LIGHT__.revision), '160');
    await page.screenshot({ path: path.join(output, name + '-title.png') });
    await page.locator('#open-map').click();
    assert.equal(await page.locator('#map .map-node').count(), 20);
    await page.screenshot({ path: path.join(output, name + '-map.png') });
    await page.locator('#map-back').click();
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
    const phone = await browser.newPage({ offline: true, viewport: { width: 390, height: 844 }, hasTouch: name === 'Chromium' });
    await phone.goto(pathToFileURL(file).href);
    await phone.locator('#continue-game').waitFor();
    assert.equal(await phone.locator('#home').evaluate(screen => screen.scrollWidth <= screen.clientWidth + 1), true);
    await phone.screenshot({ path: path.join(output, name + '-phone.png') });
    await phone.close();
    t.diagnostic('Physical file://, navigator.onLine=false, zero attempted network requests, keyboard/pointer, completion, reload and phone layout');
  });
}
