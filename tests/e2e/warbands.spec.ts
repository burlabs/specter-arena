import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

// FP-69 T6: warbands on the FIXTURE harness. The warbands fixture is chosen with `?warbands=`.
test.use({ locale: 'en-US', timezoneId: 'UTC', viewport: { width: 1360, height: 900 } });

const NOW = new Date('2026-11-25T15:00:00Z');
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

async function openArena(page: Page, query: string) {
  await page.clock.setFixedTime(NOW);
  await page.goto(`./?scenario=arena&${query}`);
  await expect(page.getByRole('group', { name: 'Arena map' })).toBeVisible();
  await expect(page.locator('.sa-token--specter').first()).toBeVisible();
}

const atlas = (page: Page) => page.locator('.sa-token--specter[aria-label^="Atlas"]');
const brindle = (page: Page) => page.locator('.sa-token--specter[aria-label^="Brindle"]');
/** The inspector's Warband section, found by its heading. */
const section = (page: Page) => page.locator('.sa-arena-inspector section').filter({ has: page.getByRole('heading', { name: /^Warband of/ }) });
/** The box of every Specter and minion. */
const places = (page: Page) =>
  page.locator('.sa-token').evaluateAll((nodes) =>
    nodes
      .map((node) => {
        const box = node.getBoundingClientRect();
        return [node.getAttribute('data-token'), ...[box.x, box.y, box.width, box.height].map((n) => n.toFixed(1))].join(' ');
      })
      .sort(),
  );

test('B-1 no helper, and a backend without the route, draw nothing (FP-69-AC18)', async ({ page }) => {
  for (const name of ['none', 'unsupported']) {
    await openArena(page, `warbands=${name}`);
    await expect(page.locator('.sa-warband')).toHaveCount(0);
    await expect(atlas(page)).not.toHaveAttribute('aria-label', /helper/);
    await atlas(page).click();
    await expect(page.locator('.sa-arena-inspector')).toContainText('Atlas');
    await expect(section(page)).toHaveCount(0);
  }
  await expect(page.locator('.sa-emblem-guide')).not.toContainText('Spirits');
});

test('B-2 one helper, three, and the rest after one leaves (FP-69-AC11, FP-69-AC13)', async ({ page }) => {
  for (const [name, spirits, totals] of [
    ['one', 1, '1 helper: 1 working'],
    ['three', 3, '3 helpers: 2 working, 1 resting'],
    ['ended', 2, '2 helpers: 1 working, 1 resting'],
  ] as const) {
    await openArena(page, `warbands=${name}`);
    await expect(atlas(page).locator('[data-spirit]')).toHaveCount(spirits);
    await expect(atlas(page)).toHaveAttribute('aria-label', new RegExp(totals));
  }
  await atlas(page).click();
  await expect(section(page).getByRole('heading')).toHaveText('Warband of 2 helpers: 1 working, 1 resting');
  await expect(section(page).getByRole('listitem')).toHaveText(['Helper 1: resting for 6 min', 'Helper 2: working']);
  expect(await new AxeBuilder({ page }).include('.sa-arena-inspector').withTags(WCAG_TAGS).analyze().then((r) => r.violations.map((v) => v.id))).toEqual([]);
});

test('B-3 eight helpers: five spirits, "+2", and the waiting one only as its wisp (FP-69-AC09, FP-69-AC10)', async ({ page }) => {
  await openArena(page, 'warbands=crowd');
  expect(await atlas(page).locator('[data-spirit]').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-spirit')))).toEqual(['working', 'working', 'working', 'unknown', 'resting']);
  expect(await atlas(page).locator('.sa-warband').evaluate((node) => getComputedStyle(node, '::after').content)).toBe('"+2"');
  await openArena(page, 'warbands=crowd&waits=helper');
  await expect(brindle(page).locator('.sa-wisp')).toHaveCount(1);
  await expect(brindle(page).locator('[data-spirit]')).toHaveCount(3);
  await expect(brindle(page)).toHaveAttribute('aria-label', /4 helpers: 2 working, 1 waiting, 1 resting/);
});

test('B-4 what a click lands on, and where everybody stands, is the same with and without spirits (FP-69-AC16, FP-69-AC17)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openArena(page, 'warbands=crowd');
  await expect(page.locator('[data-spirit]')).toHaveCount(8);
  // Every spirit, and each warband's box stretched right over its "+N".
  const points = await page.locator('[data-spirit], .sa-warband').evaluateAll((nodes) =>
    nodes.flatMap((node) => {
      const box = node.getBoundingClientRect();
      const across = node.matches('.sa-warband') ? [0.2, 0.5, 0.8, 1.5, 1.6, 1.7] : [0.2, 0.5, 0.8];
      return across.flatMap((x) => [0.2, 0.5, 0.8].map((y) => [box.x + box.width * x, box.y + box.height * y] as const));
    }),
  );
  const targets = () => page.evaluate((list) => list.map(([x, y]) => document.elementFromPoint(x, y)?.closest('[data-token]')?.getAttribute('data-token') ?? null), points);
  const withSpirits = { targets: await targets(), places: await places(page) };
  await openArena(page, 'warbands=none');
  await expect(page.locator('[data-spirit]')).toHaveCount(0);
  expect(withSpirits).toEqual({ targets: await targets(), places: await places(page) });
});

test('B-5 spirits stand still, animated map or not, with the same drawing and words (FP-69-AC15)', async ({ page }) => {
  const look = async () => ({
    moving: await page.locator('.sa-warband, .sa-warband *').evaluateAll((nodes) => nodes.filter((node) => getComputedStyle(node).animationName !== 'none').length),
    drawn: await atlas(page).locator('.sa-warband').innerHTML(),
    totals: /3 helpers: 2 working, 1 resting/.test((await atlas(page).getAttribute('aria-label')) ?? ''),
  });
  await openArena(page, 'warbands=three');
  await expect(page.locator('.sa-arena-scene')).toHaveClass(/sa-is-animated/);
  const animated = await look();
  expect(animated).toMatchObject({ moving: 0, totals: true });
  await page.getByRole('button', { name: 'Pause animation' }).click();
  expect(await look()).toEqual(animated);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openArena(page, 'warbands=three');
  await expect(page.locator('.sa-arena-scene')).toHaveClass(/sa-is-static/);
  expect(await look()).toEqual(animated);
});

test('B-6 on a phone the map hides the spirits and the inspector still lists them', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openArena(page, 'warbands=three');
  await expect(atlas(page).locator('.sa-warband')).toBeHidden();
  await atlas(page).click();
  await expect(section(page).getByRole('listitem')).toHaveCount(3);
  await expect(atlas(page)).toHaveAttribute('aria-label', /3 helpers: 2 working, 1 resting/);
});

test('B-7 the guide explains the spirits and has no accessibility violation', async ({ page }) => {
  await openArena(page, 'warbands=three');
  await page.getByRole('button', { name: 'What the emblems mean' }).click();
  await expect(page.getByText('Spirits are helper chats: open eyes working, closed eyes resting, dashed unknown.')).toBeVisible();
  expect(await new AxeBuilder({ page }).include('.sa-emblem-guide').withTags(WCAG_TAGS).analyze().then((r) => r.violations.map((v) => v.id))).toEqual([]);
});

test.describe('on a touch phone (FP-68)', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('B-8 upright or turned, the map hides the spirits, needs you comes first and a tap lists the warband', async ({ page }) => {
    await openArena(page, 'warbands=crowd&waits=helper');
    for (const size of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
      await page.setViewportSize(size);
      await expect(page.locator('.sa-warband')).toHaveCount(2);
      expect(await page.locator('.sa-warband').evaluateAll((nodes) => nodes.filter((node) => node.checkVisibility()).length)).toBe(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
      const [needs, map] = await Promise.all(['.sa-needs-you', '.sa-arena-viewport'].map((part) => page.locator(part).evaluate((node) => node.getBoundingClientRect().top)));
      expect(needs!).toBeLessThan(map!);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await atlas(page).tap();
    await expect(section(page).getByRole('heading')).toHaveText('Warband of 8 helpers: 3 working, 1 waiting, 1 unknown, 3 resting');
    await expect(section(page).getByRole('listitem')).toHaveCount(8);
  });
});
