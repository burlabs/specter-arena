import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

test.use({ locale: 'en-US', timezoneId: 'UTC', viewport: { width: 1280, height: 900 } });

const TUESDAY = new Date('2026-11-25T15:00:00Z');
const MIN = 60_000;
const KEY = 'specter-arena:last-visit:v1';

const card = (page: Page) => page.getByRole('region', { name: 'While you were away' });
const calls = (page: Page) => page.evaluate(() => (window as unknown as { __specterFixtureCalls: { method: string; path: string }[] }).__specterFixtureCalls);

/** Fixes the clock like recap.spec.ts, and seeds the last visit `agoMs` before it (null: a first visit). */
async function openArena(page: Page, agoMs: number | null) {
  await page.clock.setFixedTime(TUESDAY);
  if (agoMs !== null) {
    await page.addInitScript(([key, at]) => window.localStorage.setItem(key as string, JSON.stringify({ v: 1, atMs: at })), [KEY, TUESDAY.getTime() - agoMs]);
  }
  await page.goto('./?scenario=arena');
  await expect(page.getByRole('group', { name: 'Arena map' })).toBeVisible();
}

const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('FP66-S1 the card shows 9 h 12 min and five ended runs, four of them cleanly, at 1280 px with no sideways scroll', async ({ page }) => {
  await openArena(page, (9 * 60 + 12) * MIN);
  await expect(card(page)).toBeVisible();
  await expect(card(page).getByText(/^9 h 12 min, since /)).toBeVisible();
  const ended = card(page).getByRole('listitem').filter({ hasText: 'Runs ended' });
  await expect(ended).toContainText('5');
  await expect(ended).toContainText('4 cleanly, 1 otherwise');
  await expect(card(page).getByRole('listitem').filter({ hasText: 'Still going' })).toContainText('1');
  await expect(card(page).getByRole('table')).toBeVisible();
  expect(await sideways(page)).toBeLessThanOrEqual(0);
  const box = (await card(page).boundingBox())!;
  const region = (await page.getByRole('region', { name: 'Arena', exact: true }).boundingBox())!;
  expect(Math.abs(box.width - region.width)).toBeLessThanOrEqual(1);
});

test.describe('390 px', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('FP66-S2 the card fits a phone: the parts stack, the table rows become blocks, and nothing scrolls sideways', async ({ page }) => {
    await openArena(page, 3 * 60 * MIN);
    await expect(card(page)).toBeVisible();
    await card(page).getByText('By Specter').click(); // FP-68: on a phone the table waits behind this toggle.
    await expect(card(page).getByRole('table')).toBeVisible();
    expect(await sideways(page)).toBeLessThanOrEqual(0);
    const box = (await card(page).boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    const first = card(page).getByRole('row').nth(1);
    await expect(first.getByRole('cell').first()).toHaveCSS('display', 'flex');
    await expect(card(page).getByRole('button', { name: 'Play it back' })).toBeVisible();
    await expect(card(page).getByRole('button', { name: 'Dismiss' })).toBeVisible();
  });
});

test.describe('1920 px', () => {
  test.use({ viewport: { width: 1920, height: 1000 } });

  test('FP66-S3 the card spans the Arena page it sits in', async ({ page }) => {
    await openArena(page, 3 * 60 * MIN);
    const box = (await card(page).boundingBox())!;
    const region = (await page.getByRole('region', { name: 'Arena', exact: true }).boundingBox())!;
    expect(Math.abs(box.width - region.width)).toBeLessThanOrEqual(1);
    expect(await sideways(page)).toBeLessThanOrEqual(0);
  });

  // FP-66-AC17: FP-65's full-width page rule (`.sa-page:has(.sa-arena)`) lifts the 1480 px cap.
  test('FP66-S3b the card leaves no empty side margin at 1920 px', async ({ page }) => {
    await openArena(page, 3 * 60 * MIN);
    const box = (await card(page).boundingBox())!;
    expect(box.width).toBeGreaterThan(1920 - 120);
  });
});

test('FP66-S4 Play it back opens the player on the card period, and Exit to live brings the card back', async ({ page }) => {
  await openArena(page, 3 * 60 * MIN);
  await card(page).getByRole('button', { name: 'Play it back' }).click();
  await expect(page.getByRole('slider', { name: 'Playback position' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Arena: While you were away' })).toBeVisible();
  const periods = (await calls(page)).map((call) => call.path).filter((path) => path.includes('/recap?'));
  expect(periods).toHaveLength(2);
  expect(periods[0]).toBe(periods[1]);
  const params = new URL(periods[0]!, 'http://x').searchParams;
  expect(Number(params.get('toMs'))).toBe(TUESDAY.getTime());
  expect(Number(params.get('fromMs'))).toBe(TUESDAY.getTime() - 3 * 60 * MIN);
  await page.getByRole('button', { name: 'Exit to live' }).click();
  await expect(card(page)).toBeVisible();
});

test('FP66-S5 Dismiss closes the card', async ({ page }) => {
  await openArena(page, 3 * 60 * MIN);
  await card(page).getByRole('button', { name: 'Dismiss' }).click();
  await expect(card(page)).toHaveCount(0);
});

test('FP66-S6 no card after 29 minutes, on a first visit, and the card makes no write', async ({ page }) => {
  await openArena(page, 29 * MIN);
  await expect(card(page)).toHaveCount(0);
  expect((await calls(page)).filter((call) => call.path.includes('/recap?'))).toEqual([]);
});

test('FP66-S7 no card on a first visit', async ({ page }) => {
  await openArena(page, null);
  await expect(card(page)).toHaveCount(0);
});

test('FP66-S8 the card reads and shows only: every request is a GET', async ({ page }) => {
  await openArena(page, 3 * 60 * MIN);
  await card(page).getByRole('button', { name: 'Play it back' }).click();
  await expect(page.getByRole('slider', { name: 'Playback position' })).toBeVisible();
  expect((await calls(page)).filter((call) => call.method !== 'GET')).toEqual([]);
});
