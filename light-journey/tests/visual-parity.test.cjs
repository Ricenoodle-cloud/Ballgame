const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { test } = require('node:test');
const { chromium } = require('playwright');
const { offlineHtml } = require('./local-game.cjs');
const levels = require('./levels.snapshot.json');

const crop = { x: 134, y: 188, width: 692, height: 324 };
const checkpoint = process.env.LIGHT_JOURNEY_VISUAL_LEVEL;
if (checkpoint !== undefined) assert.ok(levels[Number(checkpoint) - 1], 'Select an original level from 1 to 10');

test('all ten original camera compositions match the modular production build', { timeout: 300000 }, async t => {
  const modularHtml = await fs.readFile(path.join(__dirname, '../dist/web/index.html'), 'utf8');
  const browser = await chromium.launch({
    executablePath: process.env.LIGHT_JOURNEY_CHROMIUM_PATH || undefined,
    args: ['--enable-unsafe-swiftshader'],
  });
  t.after(() => browser.close());
  const pages = [];
  const lifecycle = new Map();
  for (const html of [offlineHtml(), modularHtml]) {
    const context = await browser.newContext({ offline: true, viewport: { width: 960, height: 640 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    if (html === modularHtml) {
      await page.addInitScript(() => localStorage.setItem('light-journey-level-v2', '9'));
      await page.route('https://light-journey.test/', route => route.fulfill({ contentType: 'text/html', body: html }));
      await page.goto('https://light-journey.test/');
      await page.locator('#continue-game').click();
      await page.locator('#tutorial-skip').click();
    } else {
      await page.setContent(html);
    }
    await page.waitForFunction(() => Boolean(window.__LIGHT__));
    const client = await context.newCDPSession(page);
    lifecycle.set(page, client);
    await client.send('Page.setWebLifecycleState', { state: 'frozen' });
    pages.push(page);
  }

  for (const [index, level] of levels.entries()) {
    await t.test(level.name, { skip: checkpoint !== undefined && index + 1 !== Number(checkpoint) }, async () => {
      const frames = [];
      for (const page of pages) {
        const client = lifecycle.get(page);
        await client.send('Page.setWebLifecycleState', { state: 'active' });
        await page.bringToFront();
        // Both renderers start each level with the same ambient seed.
        await page.evaluate(() => {
          let seed = 417;
          Math.random = () => {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            return seed / 0x100000000;
          };
        });
        const modular = page === pages[1];
        if (modular) await page.locator('#game-map').click();
        await page.locator(`[data-level="${index}"]`).click();
        if (modular) await page.locator('#map-play').click();
        assert.equal(await page.locator('#narration').textContent(), level.poem);
        frames.push((await page.screenshot({ clip: crop })).toString('base64'));
        if (page === pages[0]) await client.send('Page.setWebLifecycleState', { state: 'frozen' });
      }

      const difference = await pages[1].evaluate(async ({ frames, width, height }) => {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        const pixels = [];
        for (const frame of frames) {
          const img = new Image();
          img.src = `data:image/png;base64,${frame}`;
          await img.decode();
          ctx.drawImage(img, 0, 0);
          pixels.push(ctx.getImageData(0, 0, width, height).data);
        }
        let changed = 0;
        for (let i = 0; i < pixels[0].length; i += 4) {
          const delta = Math.abs(pixels[0][i] - pixels[1][i]) + Math.abs(pixels[0][i + 1] - pixels[1][i + 1]) +
            Math.abs(pixels[0][i + 2] - pixels[1][i + 2]);
          if (delta > 36) changed++;
        }
        return changed / (width * height);
      }, { frames, width: crop.width, height: crop.height });
      await lifecycle.get(pages[1]).send('Page.setWebLifecycleState', { state: 'frozen' });
      t.diagnostic(`Chapter ${index + 1} ${level.name}: ${(difference * 100).toFixed(3)}% changed pixels`);
      assert.ok(difference < .01, `More than 1% of the scene changed in ${level.name}`);
    });
  }
});
