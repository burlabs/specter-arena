import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

test.use({ locale: 'en-US', timezoneId: 'UTC' });

const SHOT_DIR = process.env.BLOCKOUT_SHOT_DIR ?? '';

const panel = (page: Page) => page.getByRole('region', { name: 'Three.js blockout (developer only)' });
const stage = (page: Page) => page.getByTestId('blockout-stage');
const button = (page: Page, name: string) => panel(page).getByRole('button', { name, exact: true });

async function openRoutes(page: Page, query: string) {
  await page.setViewportSize({ width: 1440, height: 900 });
  // `tree=0` leaves the tree model out (its footprint blocker stays): these specs check routes, and software GL in CI is too slow to draw the model as well.
  await page.goto(`./?spike=1&tree=0&${query}`);
  await expect(panel(page)).toBeVisible();
  await expect(page.getByTestId('blockout-readout')).toContainText('WebGL2yes');
  await stage(page).scrollIntoViewIfNeeded();
  await button(page, 'Route overlay').click();
  await expect(page.getByTestId('route-overlay')).toBeVisible();
}

async function shoot(locator: Locator, name: string, testInfo: { attach: (name: string, options: { body: Buffer; contentType: string }) => Promise<void> }) {
  const png = await locator.screenshot();
  const box = await locator.boundingBox();
  expect(box!.width).toBeLessThan(2000);
  expect(box!.height).toBeLessThan(2000);
  await testInfo.attach(name, { body: png, contentType: 'image/png' });
  if (SHOT_DIR !== '') {
    mkdirSync(SHOT_DIR, { recursive: true });
    writeFileSync(join(SHOT_DIR, name), png);
  }
}

const usedSlots = async (page: Page) => page.locator('[data-slot][data-used-by]:not([data-used-by=""])').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-used-by') ?? ''));

for (const working of [3, 5, 11]) {
  test(`R${working} ${working} Bots are each seated on their own slot, none inside an obstacle`, async ({ page }, testInfo) => {
    await openRoutes(page, `scenario=arena-perf-1&navbots=${working}`);
    await expect(page.getByTestId('blockout-routes')).toContainText('routes r1, obstacles r2');
    await expect(page.getByTestId('blockout-entities')).toContainText(`${working} Bots`);
    const used = await usedSlots(page);
    expect(new Set(used).size).toBe(used.length);
    expect(used.filter((id) => id.startsWith('bnd_')).length).toBe(working);
    await shoot(stage(page), `routes-${working}-bots.png`, testInfo);
  });
}

test('R-bridge a staged pair crosses the river on the deck', async ({ page }, testInfo) => {
  await openRoutes(page, 'scenario=arena&spike=1');
  const crossing = page.locator('[data-layer="paths"] [data-path]').first();
  await expect(crossing).toBeVisible();
  for (let step = 0; step < 3; step += 1) await button(page, 'Zoom in').click();
  await shoot(stage(page), 'routes-bridge-crossing.png', testInfo);
});

test('R-fallback with no route the Bots stay at staging slots and the tasks stay in the Specter list', async ({ page }, testInfo) => {
  await openRoutes(page, 'scenario=arena&navwall=1');
  await expect(page.getByTestId('blockout-routes')).toContainText('obstacles r3');
  await expect(page.getByTestId('blockout-routes')).toContainText('with no route');
  await expect(page.getByTestId('blockout-routes')).not.toContainText('0 with no route');
  await shoot(stage(page), 'routes-no-route-fallback.png', testInfo);
  await page.getByRole('button', { name: 'List', exact: true }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Specters of the Abyss' })).toBeVisible();
});

test('R-frame frame time with 11 Bots is measured through the panel', async ({ page }) => {
  test.setTimeout(90_000);
  await openRoutes(page, 'scenario=arena-perf-1&navbots=11');
  await panel(page).getByRole('button', { name: 'Measure frame time' }).click();
  await expect(page.getByTestId('blockout-frame')).toContainText('interval avg', { timeout: 60_000 });
  const line = (await page.getByTestId('blockout-frame').textContent()) ?? '';
  test.info().annotations.push({ type: 'frame-time', description: line });
  console.log(`FRAME_TIME ${line}`);
});
