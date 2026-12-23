import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

test.use({ locale: 'en-US', timezoneId: 'UTC' });
test.describe.configure({ timeout: 60_000 });

const SHOT_DIR = process.env.BLOCKOUT_SHOT_DIR ?? '';

const panel = (page: Page) => page.getByRole('region', { name: 'Three.js blockout (developer only)' });
const stage = (page: Page) => page.getByTestId('blockout-stage');
const button = (page: Page, name: string) => panel(page).getByRole('button', { name, exact: true });

async function openActors(page: Page, query: string) {
  await page.setViewportSize({ width: 1440, height: 900 });
  // `tree=0` leaves the tree model out (its footprint blocker stays): these specs check the actors, and software GL in CI is too slow to draw the model as well.
  await page.goto(`./?spike=1&tree=0&${query}`);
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

const zoom = async (page: Page, steps: number) => {
  for (let step = 0; step < steps; step += 1) await button(page, 'Zoom in').click();
};
const sprites = (page: Page) => page.locator('[data-testid="actor-labels"] [data-art="sprite"]');

test('A1 two Bots on Reeve stay two actors wearing the approved sprite', async ({ page }, testInfo) => {
  await openActors(page, 'scenario=arena-perf-1&navbots=2&actorheroes=reeve,reeve');
  await expect(page.getByTestId('blockout-entities')).toContainText('2 Bots');
  await expect(sprites(page)).toHaveCount(2, { timeout: 15_000 });
  await zoom(page, 4);
  await shoot(stage(page), 'actors-two-reeve.png', testInfo);
});

test('A2 all eleven heroes wear their own approved sprite', async ({ page }, testInfo) => {
  await openActors(page, 'scenario=arena-perf-1&navbots=11&actorheroes=all');
  await expect(page.getByTestId('blockout-entities')).toContainText('11 Bots');
  await expect(sprites(page)).toHaveCount(11, { timeout: 15_000 });
  await zoom(page, 4);
  await shoot(stage(page), 'actors-all-heroes.png', testInfo);
});

test('A3 sprite edges on light and dark ground', async ({ page }, testInfo) => {
  await openActors(page, 'scenario=arena-perf-1&navbots=3&actorheroes=reeve,ember,lume');
  await expect(sprites(page)).toHaveCount(3, { timeout: 15_000 });
  await zoom(page, 6);
  await shoot(stage(page), 'actors-edges-dark.png', testInfo);
  await openActors(page, 'scenario=arena-perf-1&navbots=3&actorheroes=reeve,ember,lume&actorground=light');
  await expect(sprites(page)).toHaveCount(3, { timeout: 15_000 });
  await zoom(page, 6);
  await shoot(stage(page), 'actors-edges-light.png', testInfo);
});

test('A4 an actor behind an opaque blocker is hidden by it, and its ring stays visible', async ({ page }, testInfo) => {
  await openActors(page, 'scenario=arena-perf-1&navbots=2&actorheroes=reeve,vell&depthprobe=1');
  await expect(sprites(page)).toHaveCount(2, { timeout: 15_000 });
  await zoom(page, 6);
  await shoot(stage(page), 'actors-behind-blocker.png', testInfo);
});

test('A5 missing art falls back to a labelled placeholder', async ({ page }, testInfo) => {
  await openActors(page, 'scenario=arena-perf-1&navbots=3&actorheroes=reeve,vell,bur&actorart=none');
  await expect(page.locator('[data-testid="actor-labels"] [data-art="placeholder"]').first()).toBeVisible({ timeout: 15_000 });
  await expect(sprites(page)).toHaveCount(0);
  await zoom(page, 4);
  await shoot(stage(page), 'actors-missing-art.png', testInfo);
});

async function clickActor(page: Page, id: string) {
  await stage(page).scrollIntoViewIfNeeded();
  const box = (await page.locator(`[data-testid="actor-labels"] [data-actor="${id}"]`).boundingBox())!;
  for (let dy = 4; dy < 160; dy += 3) {
    await page.mouse.click(box.x + box.width / 2, box.y + box.height + dy);
    if ((await page.getByTestId('blockout-selected').textContent())?.startsWith('Selected')) return;
  }
  throw new Error(`no click selected ${id}`);
}

test('A6 a click on an actor selects it in the canvas, the List, the rail and the minimap together; a drag only pans', async ({ page }, testInfo) => {
  await openActors(page, 'scenario=arena-perf-1&navbots=3&actorheroes=reeve,reeve,vell');
  await expect(sprites(page)).toHaveCount(3, { timeout: 15_000 });
  await zoom(page, 4);
  const first = (await page.locator('[data-testid="actor-labels"] [data-actor^="bnd_"]').first().getAttribute('data-actor'))!;
  await stage(page).scrollIntoViewIfNeeded();
  const lb = (await page.locator(`[data-testid="actor-labels"] [data-actor="${first}"]`).boundingBox())!;
  const before = await page.getByTestId('blockout-camera').textContent();
  await page.mouse.move(lb.x + lb.width / 2, lb.y + lb.height + 25);
  await page.mouse.down();
  await page.mouse.move(lb.x + lb.width / 2 + 40, lb.y + lb.height + 25, { steps: 4 });
  await page.mouse.up();
  await expect(page.getByTestId('blockout-selected')).toHaveText('Nothing selected.');
  expect(await page.getByTestId('blockout-camera').textContent()).not.toBe(before);
  await page.getByRole('button', { name: 'List', exact: true }).first().click();
  await clickActor(page, first);
  await expect(page.locator('[data-testid="blockout-minimap"] .minimap-actor.is-selected')).toHaveCount(1);
  await expect(page.locator('.sa-arena-table__select[aria-current="true"]')).toBeVisible();
  await expect(page.locator('.sa-arena-tray__button[aria-pressed="true"]')).toHaveCount(1);
  await shoot(stage(page), 'selected-canvas-minimap.png', testInfo);
  await shoot(page.locator('tr:has(.sa-arena-table__select[aria-current="true"])'), 'selected-list-row.png', testInfo);
  await shoot(page.locator('.sa-arena-tray__button[aria-pressed="true"]'), 'selected-rail-tray.png', testInfo);
  await page.getByTestId('blockout-canvas').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.sa-arena-tray__button[aria-pressed="true"]')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('blockout-selected')).toHaveText('Nothing selected.');
});

test('A7 frame time with 11 actors is measured through the panel', async ({ page }) => {
  await openActors(page, 'scenario=arena-perf-1&navbots=11&actorheroes=all');
  await expect(sprites(page)).toHaveCount(11, { timeout: 15_000 });
  await panel(page).getByRole('button', { name: 'Measure frame time' }).click();
  await expect(page.getByTestId('blockout-frame')).toContainText('interval avg', { timeout: 60_000 });
  const line = (await page.getByTestId('blockout-frame').textContent()) ?? '';
  console.log(`FRAME_TIME ${line}`);
});

for (const width of [1920, 1440, 1024, 390]) {
  test(`A8 hero scale at ${width} px: the 2D hero over its map at fit`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('./?scenario=arena-perf-1');
    const hero = page.locator('.sa-hero__img').first();
    await expect(hero).toBeVisible();
    const heroBox = (await hero.boundingBox())!;
    const mapBox = (await page.getByRole('group', { name: 'Arena map' }).boundingBox())!;
    const minion = await page.locator('.sa-minion').first().boundingBox();
    console.log(`SCALE ${width}: hero ${heroBox.width.toFixed(1)} px, map ${mapBox.width.toFixed(1)} px, hero units ${((heroBox.width / mapBox.width) * 100).toFixed(2)}, first minion box ${minion === null ? 'none' : `${minion.width.toFixed(1)} px = ${((minion.width / mapBox.width) * 100).toFixed(2)} units`}`);
  });
}
