const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { createServer } = require('node:http');
const { networkInterfaces } = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium, firefox } = require('playwright');
const { test } = require('node:test');

const file = path.resolve(process.env.LIGHT_JOURNEY_TEST_FILE ?? path.join(__dirname, '../dist/web/index.html'));
const output = path.resolve(__dirname, '../dist/release-qa');
const hosted = process.env.LIGHT_JOURNEY_RELEASE_URL;
const isolated = process.env.LIGHT_JOURNEY_ISOLATED_NETWORK === '1';
const target = hosted ?? pathToFileURL(file).href;
const products = process.env.LIGHT_JOURNEY_FIREFOX === '1' ? [['Firefox', firefox, process.env.LIGHT_JOURNEY_FIREFOX_PATH]] :
  [['Chromium', chromium, process.env.LIGHT_JOURNEY_CHROMIUM_PATH]];
for (const [name, browserType, executablePath] of products) {
  test(`${name} plays the ${hosted ? 'published game' : 'physical HTML offline'} and restores progress`, { timeout: 180000 }, async t => {
    await fs.mkdir(output, { recursive: true });
    const browser = await browserType.launch({
      executablePath,
      headless: process.env.LIGHT_JOURNEY_HEADED !== '1',
      args: name === 'Chromium' ? ['--enable-unsafe-swiftshader'] : [],
    });
    t.after(() => browser.close());
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
    if (isolated) {
      assert.equal(hosted, undefined);
      assert.deepEqual(networkInterfaces(), {});
      await context.setOffline(true);
    } else if (!hosted) {
      const server = createServer((_request, response) => {
        response.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' });
        response.end('available');
      });
      await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
      t.after(() => server.close());
      const connectivityProbe = 'http://127.0.0.1:' + server.address().port + '/network-test';
      const control = await context.newPage();
      await control.goto(connectivityProbe);
      assert.equal(await control.locator('body').textContent(), 'available');
      await control.close();
      await context.setOffline(true);
      const disconnected = await context.newPage();
      await assert.rejects(disconnected.goto(connectivityProbe), /ERR_INTERNET_DISCONNECTED|NS_ERROR_OFFLINE/);
      await disconnected.close();
    }
    const requests = [];
    const errors = [];
    context.on('request', request => {
      const url = new URL(request.url());
      if (/^https?:$/.test(url.protocol) && (!hosted || url.origin !== new URL(hosted).origin)) requests.push(url.href);
    });
    const page = await context.newPage();
    page.on('pageerror', err => errors.push(err.message));
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
    const response = await page.goto(target);
    if (hosted) assert.equal(response.status(), 200);
    await page.waitForFunction(() => Boolean(window.__LIGHT__));
    const reportedOnline = await page.evaluate(() => navigator.onLine);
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
    await page.waitForFunction(() => window.__LIGHT__.game.player === 'a' && !window.__LIGHT__.game.moving);
    await page.keyboard.press('k');
    for (const target of ['b', 'c', 'g']) {
      const point = await page.evaluate(node => window.__LIGHT__.project(node), target);
      await page.mouse.click(point.x, point.y);
      await page.waitForFunction(node => window.__LIGHT__.game.player === node && !window.__LIGHT__.game.moving, target);
    }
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
    t.diagnostic(`${hosted ? 'Public HTTPS' : 'Physical file://'}; isolated network namespace=${isolated}; browser navigator.onLine=${reportedOnline}; no external requests; keyboard/pointer, completion, reload and phone layout`);
  });
}
