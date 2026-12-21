import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

test.use({ locale: 'en-US', timezoneId: 'UTC' });

const SHOT_DIR = process.env.BLOCKOUT_SHOT_DIR ?? '';

const panel = (page: Page) => page.getByRole('region', { name: 'Three.js blockout (developer only)' });
const stage = (page: Page) => page.getByTestId('blockout-stage');
const button = (page: Page, name: string) => panel(page).getByRole('button', { name, exact: true });

async function openActors(page: Page, query: string) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`./?spike=1&${query}`);
  await expect(panel(page)).toBeVisible();
  await expect(page.getByTestId('blockout-readout')).toContainText('WebGL2yes');
  await stage(page).scrollIntoViewIfNeeded();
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

const labels = (page: Page) => page.locator('[data-testid="actor-labels"] [data-actor]');

test('A1 two Bots on Reeve and a Patchling wear the approved sprites, other heroes keep labelled placeholders', async ({ page }, testInfo) => {
  await openActors(page, 'scenario=arena-perf-1&navbots=3&actorheroes=reeve,reeve,vell');
  await expect(page.getByTestId('blockout-entities')).toContainText('3 Bots');
  await expect(labels(page).filter({ has: page.locator('xpath=self::*[@data-art="sprite"]') })).toHaveCount(2, { timeout: 15_000 });
  await expect(labels(page).filter({ has: page.locator('xpath=self::*[@data-art="placeholder"]') }).first()).toBeVisible();
  for (let step = 0; step < 3; step += 1) await button(page, 'Zoom in').click();
  await shoot(stage(page), 'actors-two-reeve.png', testInfo);
});
