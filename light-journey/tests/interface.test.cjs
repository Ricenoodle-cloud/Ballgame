const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { test } = require('node:test');
const { chromium } = require('playwright');

const artifact = path.resolve(__dirname, '../dist/interface');
const url = 'https://light-journey.test/';
const desktop = { width: 1440, height: 900 };
const mobile = { width: 390, height: 844 };

test('title, map, settings, guide, pause and results work at desktop and phone sizes', { timeout: 240000 }, async t => {
  const html = await fs.readFile(path.resolve(__dirname, '../dist/web/index.html'), 'utf8');
  await fs.mkdir(artifact, { recursive: true });
  const browser = await chromium.launch({
    executablePath: process.env.LIGHT_JOURNEY_CHROMIUM_PATH || undefined,
    args: ['--enable-unsafe-swiftshader'],
  });
  t.after(() => browser.close());

  async function pageAt(viewport, isMobile) {
    const context = await browser.newContext({ viewport, isMobile, hasTouch: isMobile, reducedMotion: 'reduce' });
    await context.route('**/*', route => {
      assert.equal(route.request().url(), url, 'The deployed interface must not request external assets');
      return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html });
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    await page.goto(url);
    await page.waitForFunction(() => Boolean(window.__LIGHT__));
    return { page, context, errors };
  }

  async function capture(page, screen, name) {
    await page.locator(screen).waitFor();
    const visible = await page.locator(screen).evaluate(node => {
      const { left, right, top, bottom } = node.getBoundingClientRect();
      return left >= -1 && top >= -1 && right <= innerWidth + 1 && bottom <= innerHeight + 1 &&
        node.scrollWidth <= node.clientWidth + 1;
    });
    assert.ok(visible, `${screen} must fit horizontally and stay in the viewport`);
    await page.screenshot({ path: path.join(artifact, name + '.png') });
  }

  await t.test('desktop title, chapter states, about, options, guide, replay and next', async () => {
    const { page, errors, context } = await pageAt(desktop, false);
    try {
      await capture(page, '#home', 'desktop-title');
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      const artwork = { x: 780, y: 208, width: 530, height: 425 };
      await page.waitForTimeout(400);
      const firstFrame = await page.screenshot({ clip: artwork });
      await page.waitForTimeout(750);
      const secondFrame = await page.screenshot({ clip: artwork });
      assert.notDeepEqual(firstFrame, secondFrame, 'The title scene must animate when motion is enabled');
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.locator('#open-about').click();
      assert.match(await page.locator('#about-menu').textContent(), /Ricenoodle-cloud/);
      await page.locator('#about-menu [data-command="back"]').click();
      await page.locator('#home [data-command="settings"]').click();
      await page.locator('#volume').fill('0.55');
      await page.locator('#music-volume').fill('0.35');
      await page.locator('#sfx-volume').fill('0.65');
      await page.getByText('性能优先', { exact: true }).click();
      await page.locator('#vibration').uncheck();
      const renderWidth = () => page.locator('canvas').evaluate(canvas => canvas.width);
      const reducedWidth = await renderWidth();
      await page.getByText('标准', { exact: true }).click();
      assert.ok(await renderWidth() > reducedWidth, 'The quality control must change the WebGL resolution');
      await page.getByText('性能优先', { exact: true }).click();
      await capture(page, '#settings-menu', 'desktop-settings');
      await page.locator('#settings-menu [data-command="help"]').click();
      assert.equal(await page.locator('#help-steps li').count(), 4);
      await page.locator('#help-menu [data-command="back"]').click();
      await page.locator('#settings-menu [data-command="back"]').click();

      await page.locator('#open-map').click();
      await page.locator('[data-level="6"]').click();
      assert.match(await page.locator('#map-detail-title').textContent(), /回响/);
      assert.ok(await page.locator('#map-play').isDisabled());
      await capture(page, '#map', 'desktop-map');
      await page.locator('[data-level="0"]').click();
      await page.locator('#map-play').click();
      await capture(page, '#tutorial-menu', 'desktop-guide');
      await page.locator('#tutorial-next').click();
      assert.match(await page.locator('#tutorial-title').textContent(), /桥梁/);
      await page.locator('#tutorial-prev').click();
      assert.match(await page.locator('#tutorial-title').textContent(), /节点/);
      for (let i = 0; i < 4; i++) await page.locator('#tutorial-next').click();
      await page.locator('#tutorial-menu').waitFor({ state: 'hidden' });
      await capture(page, '#game-hud .game-footer', 'desktop-playing');

      const goal = await page.evaluate(() => window.__LIGHT__.project('g'));
      await page.mouse.click(goal.x, goal.y);
      await capture(page, '#results', 'desktop-results');
      await page.locator('#replay-level').click();
      assert.deepEqual(await page.evaluate(() => [window.__LIGHT__.game.player, window.__LIGHT__.game.complete]), ['s', false]);
      await page.mouse.click(goal.x, goal.y);
      await page.locator('#next-level').click();
      await page.waitForFunction(() => window.__LIGHT__.game.index === 1);
      await page.locator('#pause').click();
      await capture(page, '#pause-menu', 'desktop-pause');
      await page.locator('#pause-menu [data-command="help"]').click();
      await page.locator('#help-menu[open]').waitFor();
      await page.locator('#help-menu [data-command="back"]').click();
      await page.locator('#pause-menu [data-command="home"]').click();
      await page.locator('#home').waitFor();

      await page.reload();
      await page.locator('#home [data-command="settings"]').click();
      assert.equal(await page.locator('#volume').inputValue(), '0.55');
      assert.equal(await page.locator('#music-volume').inputValue(), '0.35');
      assert.equal(await page.locator('#sfx-volume').inputValue(), '0.65');
      assert.ok(await page.locator('[name="quality"][value="performance"]').isChecked());
      assert.equal(await page.locator('#vibration').isChecked(), false);
      await page.locator('#settings-menu [data-command="back"]').click();
      await page.locator('#continue-game').click();
      assert.equal(await page.locator('#tutorial-menu').isVisible(), false);
      assert.match(await page.locator('#chapter').textContent(), /02 \/ 断桥/);
      await page.locator('#pause').click();
      await page.locator('#pause-menu [data-command="map"]').click();
      assert.equal(await page.locator('[data-level="0"]').getAttribute('data-status'), 'completed');
      assert.equal(await page.locator('[data-level="1"]').getAttribute('data-status'), 'available');
      assert.equal(await page.locator('[data-level="2"]').getAttribute('data-status'), 'locked');
      await page.locator('#map-back').click();
      await page.locator('.game-footer').waitFor();
      assert.equal(await page.locator('body').getAttribute('data-screen'), 'game');
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });

  await t.test('touch controls, compact title and map, skip guide and restart confirmation', async () => {
    const { page, errors, context } = await pageAt(mobile, true);
    try {
      await capture(page, '#home', 'mobile-title');
      await page.locator('#open-map').tap();
      await page.locator('[data-level="9"]').tap();
      await capture(page, '#map', 'mobile-map');
      assert.ok(await page.locator('#map-play').isDisabled());
      await page.locator('#map-back').tap();
      await page.locator('#start-new').tap();
      await page.locator('#tutorial-skip').tap();
      const goal = await page.evaluate(() => window.__LIGHT__.project('g'));
      await page.touchscreen.tap(goal.x, goal.y);
      await capture(page, '#results', 'mobile-results');
      await page.locator('#results [data-command="map"]').tap();
      await page.locator('#map-back').tap();
      assert.ok(await page.locator('#results').isVisible());
      await page.locator('#replay-level').tap();
      await page.locator('#restart').tap();
      await capture(page, '#restart-menu', 'mobile-restart');
      await page.locator('#restart-menu [data-command="back"]').tap();
      await page.locator('#pause').tap();
      await page.locator('#pause-menu [data-command="restart"]').tap();
      await page.locator('#restart-menu [data-command="back"]').tap();
      assert.ok(await page.locator('#pause-menu').isVisible());
      await page.locator('#pause-menu [data-command="settings"]').tap();
      await capture(page, '#settings-menu', 'mobile-settings');
      await page.locator('#settings-menu [data-command="back"]').tap();
      await page.locator('#resume').tap();
      await page.reload();
      await page.locator('#continue-game').tap();
      assert.equal(await page.locator('#tutorial-menu').isVisible(), false);
      const restoredGoal = await page.evaluate(() => window.__LIGHT__.project('g'));
      await page.touchscreen.tap(restoredGoal.x, restoredGoal.y);
      await page.locator('#results [data-command="home"]').tap();
      await page.locator('#home').waitFor();
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });
});
