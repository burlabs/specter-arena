import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

// FP-68: the phone view, on an emulated touch phone. A viewport width alone never shows the touch behaviour.
test.use({ locale: 'en-US', timezoneId: 'UTC', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

const NOW = new Date('2026-11-25T15:00:00Z');
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

/** Twelve waits and a last visit three hours ago, so every part of the page is there. */
async function openArena(page: Page) {
  await page.clock.setFixedTime(NOW);
  await page.addInitScript((at) => window.localStorage.setItem('specter-arena:last-visit:v1', JSON.stringify({ v: 1, atMs: at })), NOW.getTime() - 3 * 3_600_000);
  await page.goto('./?scenario=arena&waits=twelve');
  await expect(map(page)).toBeVisible();
  await expect(away(page)).toBeVisible();
  await expect(page.locator('.sa-arena-map.sa-has-art')).toBeVisible();
}

const map = (page: Page) => page.getByRole('group', { name: 'Arena map' });
const panel = (page: Page) => page.getByRole('region', { name: 'Needs you' });
const away = (page: Page) => page.getByRole('region', { name: 'While you were away' });
const bar = (page: Page) => page.getByRole('button', { name: 'Needs you 12' });
const zoom = async (page: Page) => Number.parseFloat((await page.locator('.sa-arena-zoom').textContent()) ?? '');
const top = async (page: Page, selector: string) => page.locator(selector).first().evaluate((node) => node.getBoundingClientRect().top + window.scrollY);
const stage = (page: Page) => page.locator('.sa-arena-stage').evaluate((node) => ({ x: Number.parseFloat((node as HTMLElement).style.left), y: Number.parseFloat((node as HTMLElement).style.top) }));

type Point = [number, number];

/** Real touch input: every finger moves from its start to its end in 12 steps. A mouse drag never scrolls a page. */
async function fingers(page: Page, from: Point[], to: Point[]) {
  const client = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: Point[]) => client.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  await send('touchStart', from);
  for (let step = 1; step <= 12; step += 1) {
    await send('touchMove', from.map(([x, y], i): Point => [x + ((to[i]![0] - x) * step) / 12, y + ((to[i]![1] - y) * step) / 12]));
    await new Promise((done) => setTimeout(done, 16));
  }
  await send('touchEnd', []);
}

/** Brings the map to the middle of the screen and returns its own middle. */
async function middle(page: Page): Promise<Point> {
  await map(page).evaluate((node) => node.scrollIntoView({ block: 'center' }));
  const box = (await map(page).boundingBox())!;
  return [box.x + box.width / 2, box.y + box.height / 2];
}

const smallControls = (page: Page) =>
  page.locator('.specter-arena-root').evaluate((root) =>
    [...root.querySelectorAll('button, summary, [role="tab"]')]
      .filter((node) => node.checkVisibility() && node.closest('.sa-arena-frame') === null && node.getBoundingClientRect().height < 43.95)
      .map((node) => `${node.getAttribute('aria-label') ?? node.textContent}: ${node.getBoundingClientRect().height}`),
  );

test('PH-1 the page opens on what needs you, in the DOM and on screen (FP-68-AC01, FP-68-AC02)', async ({ page }) => {
  await openArena(page);
  const parts = ['.sa-arena-toolbar', '.sa-needs-you', '.sa-arena-hud', '.sa-arena-viewport', '.sa-arena-tray', '.sa-away', '.sa-patrol-board'];
  const tops = await Promise.all(parts.map((part) => top(page, part)));
  expect(tops).toEqual([...tops].sort((a, b) => a - b));
  const order = await page.evaluate((all) => [...document.querySelectorAll(all.join(','))].map((node) => all.find((part) => node.matches(part))), parts);
  expect(order).toEqual(parts);
  expect(tops[1]).toBeLessThanOrEqual(460);
  expect(tops[3]).toBeLessThanOrEqual(760);
});

test('PH-2 three waits, then every wait after Show all (FP-68-AC03)', async ({ page }) => {
  await openArena(page);
  await expect(panel(page).locator('[data-wait]')).toHaveCount(3);
  await panel(page).getByRole('button', { name: 'Show all 12' }).tap();
  await expect(panel(page).locator('[data-wait]')).toHaveCount(12);
  await expect(panel(page).getByRole('button', { name: 'Show fewer' })).toHaveAttribute('aria-expanded', 'true');
});

test('PH-3 at 1x a swipe that starts on the map or on a token scrolls the page (FP-68-AC04)', async ({ page }) => {
  await openArena(page);
  const [x, y] = await middle(page);
  const before = await page.evaluate(() => window.scrollY);
  await fingers(page, [[x - 150, y + 60]], [[x - 150, y - 60]]);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before + 60);
  await middle(page);
  const token = (await page.locator('[data-scene-node="enemy"]').first().boundingBox())!;
  const from = await page.evaluate(() => window.scrollY);
  await fingers(page, [[token.x + token.width / 2, token.y + token.height / 2]], [[token.x + token.width / 2, token.y - 120]]);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(from + 60);
  expect(await zoom(page)).toBe(1);
});

test('PH-4 two fingers zoom around the point between them, one finger then moves the map, and Fit map gives the page back (FP-68-AC05, FP-68-AC06)', async ({ page }) => {
  await openArena(page);
  const [x, y] = await middle(page);
  const scroll = await page.evaluate(() => window.scrollY);
  // The lower finger stays and the upper one moves: a plain two-finger scroll would look the same to the browser.
  await fingers(page, [[x, y + 40], [x, y - 20]], [[x, y + 40], [x, y - 80]]);
  await expect.poll(() => zoom(page)).toBe(2);
  const start = await stage(page);
  await fingers(page, [[x, y]], [[x - 50, y - 20]]);
  await expect.poll(async () => Math.round((await stage(page)).x - start.x)).toBe(-50);
  // A drag straight down is the one the page would take if the map did not hold it.
  const high = await stage(page);
  await fingers(page, [[x, y - 30]], [[x, y + 30]]);
  await expect.poll(async () => Math.round((await stage(page)).y - high.y)).toBe(60);
  expect(await page.evaluate(() => window.scrollY)).toBe(scroll);
  await fingers(page, [[x - 20, y], [x + 20, y]], [[x - 160, y], [x + 160, y]]);
  await expect.poll(() => zoom(page)).toBe(2.5);
  await fingers(page, [[x - 150, y], [x + 150, y]], [[x - 20, y], [x + 20, y]]);
  await expect.poll(() => zoom(page)).toBe(1);
  await fingers(page, [[x - 40, y], [x + 40, y]], [[x - 80, y], [x + 80, y]]);
  await expect.poll(() => zoom(page)).toBe(2);
  expect(await page.evaluate(() => window.scrollY)).toBe(scroll);
  expect(await page.evaluate(() => window.visualViewport?.scale)).toBe(1);
  await page.getByRole('button', { name: 'Fit map' }).tap();
  const [x2, y2] = await middle(page);
  await fingers(page, [[x2 - 150, y2 + 60]], [[x2 - 150, y2 - 60]]);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(scroll + 60);
});

test('PH-4b the map point between two fingers stays between them, away from the middle too (FP-68-AC06)', async ({ page }) => {
  await openArena(page);
  const [x, y] = await middle(page);
  const under = () =>
    page.locator('.sa-arena-stage').evaluate((node, at) => {
      const box = node.getBoundingClientRect();
      return [(at[0]! - box.left) / box.width, (at[1]! - box.top) / box.height];
    }, [x - 80, y + 40]);
  const before = await under();
  await fingers(page, [[x - 100, y + 40], [x - 60, y + 40]], [[x - 120, y + 40], [x - 40, y + 40]]);
  await expect.poll(() => zoom(page)).toBe(2);
  const now = await under();
  expect(now[0]).toBeCloseTo(before[0]!, 2);
  expect(now[1]).toBeCloseTo(before[1]!, 2);
});

test('PH-5 every control outside the map is 44 px high, with every part open and on each recap (FP-68-AC07)', async ({ page }) => {
  await openArena(page);
  expect(await smallControls(page)).toEqual([]);
  await panel(page).getByRole('button', { name: 'Show all 12' }).tap();
  await page.getByRole('button', { name: 'List', exact: true }).tap();
  await page.getByRole('button', { name: 'Show Specter rail' }).tap();
  await page.getByRole('button', { name: 'Night patrols' }).tap();
  await page.getByText('By Specter').tap();
  await page.getByText('Operational details').tap();
  await page.locator('.sa-arena-rail__row').first().tap();
  await expect(page.locator('.sa-arena-inspector')).toBeVisible();
  expect(await smallControls(page)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.getByRole('button', { name: 'Yesterday' }).tap();
  await expect(page.getByRole('slider', { name: 'Playback position' })).toBeVisible();
  expect(await smallControls(page)).toEqual([]);
});

test('PH-6 every drawn enemy has a row in the List view that opens the same details (FP-68-AC08)', async ({ page }) => {
  await openArena(page);
  const drawn = await page.locator('[data-scene-node="enemy"]').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-label') ?? ''));
  expect(drawn.length).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'List', exact: true }).tap();
  const rows = await page.locator('.sa-arena-table__select').allTextContents();
  for (const label of drawn) expect(rows.some((row) => label.startsWith(row)), label).toBe(true);
  await page.locator('.sa-arena-table__select').nth(rows.findIndex((row) => drawn[0]!.startsWith(row))).tap();
  await expect(page.locator('[data-scene-node="enemy"][aria-pressed="true"]')).toHaveCount(1);
  await expect(page.locator('.sa-arena-inspector')).toBeVisible();
});

for (const [width, height] of [[320, 640], [360, 740], [375, 667], [390, 844], [430, 932], [740, 360], [844, 390]] as const) {
  test(`PH-7 no sideways page scroll at ${width} x ${height} (FP-68-AC09)`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openArena(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await page.getByText('By Specter').tap();
    await expect(away(page).getByRole('table')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await page.getByRole('button', { name: 'What the emblems mean' }).tap();
    const guide = (await page.locator('.sa-emblem-guide__panel').boundingBox())!;
    expect(guide.x).toBeGreaterThanOrEqual(0);
    expect(guide.x + guide.width).toBeLessThanOrEqual(width);
    expect(await smallControls(page)).toEqual([]);
  });
}

test('PH-8 the bar shows only while the panel is off screen, leads back to it, and covers no control at the page end (FP-68-AC10, FP-68-AC11)', async ({ page }) => {
  await openArena(page);
  await expect(bar(page)).toHaveCount(0);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(bar(page)).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const plate = (await bar(page).boundingBox())!;
  const last = (await page.locator('.sa-arena-foot').boundingBox())!;
  expect(last.y + last.height).toBeLessThanOrEqual(plate.y);
  expect(await bar(page).evaluate((node) => node.closest('[aria-live], [role="status"], [role="alert"]'))).toBeNull();
  await bar(page).tap();
  await expect(panel(page)).toBeInViewport();
  await expect(panel(page).locator('[data-wait]').first()).toBeFocused();
  await expect(bar(page)).toHaveCount(0);
});

test('PH-9 the away card is short: counts, patrols, gap and buttons, with the table behind By Specter (FP-68-AC12)', async ({ page }) => {
  await openArena(page);
  await expect(away(page).getByRole('listitem').filter({ hasText: 'Runs ended' })).toBeVisible();
  await expect(away(page).getByText('Patrols now')).toBeVisible();
  await expect(away(page).getByText(/not collected$/)).toBeVisible();
  await expect(away(page).getByRole('button', { name: 'Play it back' })).toBeVisible();
  await expect(away(page).getByRole('table')).toHaveCount(0);
  await away(page).getByText('By Specter').tap();
  await expect(away(page).getByRole('table')).toBeVisible();
});

test('PH-10 the map draws no patrol mark and no elapsed words; the patrol board and Needs you still have them (FP-68-AC13)', async ({ page }) => {
  await openArena(page);
  await expect(page.locator('.sa-patrol-mark').first()).toBeHidden();
  const tag = page.locator('.sa-bound__tag').first();
  await expect(tag).toBeVisible();
  expect(await tag.evaluate((node) => getComputedStyle(node, '::after').display)).toBe('none');
  await expect(panel(page).getByText('12 min')).toBeVisible();
  await page.getByRole('button', { name: 'Night patrols' }).tap();
  await expect(page.locator('.sa-patrol-tile').first()).toBeVisible();
});

test('PH-11 turning the phone keeps the selection, the zoom and the open lists (FP-68-AC14)', async ({ page }) => {
  await openArena(page);
  await panel(page).getByRole('button', { name: 'Show all 12' }).tap();
  await page.getByRole('button', { name: 'List', exact: true }).tap();
  await page.getByRole('button', { name: 'Zoom in' }).tap();
  await page.locator('.sa-arena-tray__button').first().tap();
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.locator('.sa-arena-hud')).toBeVisible();
  expect(await zoom(page)).toBe(1.25);
  await expect(page.locator('.sa-arena-tray__button').first()).toHaveAttribute('aria-pressed', 'true');
  await expect(panel(page).locator('[data-wait]')).toHaveCount(12);
  await expect(page.locator('.sa-arena-list')).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await zoom(page)).toBe(1.25);
  await expect(page.locator('.sa-arena-list')).toBeVisible();
});

test('PH-12 the phone page has no accessibility violation, bar included', async ({ page }) => {
  await openArena(page);
  await away(page).scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(bar(page)).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).include('.specter-arena-root').withTags(WCAG_TAGS).analyze();
  expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.target).join(' ')}`)).toEqual([]);
});

for (const [width, share] of [[320, 0.212], [360, 0.236], [390, 0.25]] as const) {
  test(`PH-14 at ${width} px the map controls are one row of 44 px targets and the map keeps its share (FP-68-AC07, FP-68-AC09)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('./?scenario=arena');
    await expect(page.locator('.sa-arena-map.sa-has-art')).toBeVisible();
    const ratio = await page.evaluate(() => {
      const root = document.querySelector('.specter-arena-root')!;
      const style = getComputedStyle(root);
      const sum = (...names: string[]) => names.reduce((total, name) => total + Number.parseFloat(style.getPropertyValue(name)), 0);
      const box = root.getBoundingClientRect();
      const area = document.querySelector('.sa-arena-viewport')!.getBoundingClientRect();
      const wide = box.width - sum('padding-left', 'padding-right', 'border-left-width', 'border-right-width');
      const high = box.height - sum('padding-top', 'padding-bottom', 'border-top-width', 'border-bottom-width');
      return (area.width * area.height) / (wide * high);
    });
    expect(ratio).toBeGreaterThanOrEqual(share);
    for (const name of ['Pause animation', 'Resume animation']) {
      const pause = page.getByRole('button', { name, exact: true });
      await expect(pause).toBeVisible();
      const boxes = await page.locator('.sa-arena-hud button').evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect()).map(({ top: y, width: w, height: h }) => ({ y, w, h })));
      expect(boxes).toHaveLength(5);
      for (const { y, w, h } of boxes) {
        expect(y).toBeCloseTo(boxes[0]!.y, 0);
        expect(w).toBeGreaterThanOrEqual(43.95);
        expect(h).toBeGreaterThanOrEqual(43.95);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      await pause.tap();
    }
  });
}

test.describe('desktop', () => {
  test.use({ viewport: { width: 1360, height: 900 }, isMobile: false, hasTouch: false });

  test('PH-13 a desktop window keeps its order, its zoom row in the toolbar and its full list (FP-68-AC15)', async ({ page }) => {
    await openArena(page);
    expect(await top(page, '.sa-away')).toBeLessThan(await top(page, '.sa-arena-toolbar'));
    await expect(page.locator('.sa-arena-toolbar .sa-arena-hud')).toBeVisible();
    await expect(panel(page).locator('[data-wait]')).toHaveCount(12);
    await expect(away(page).getByRole('table')).toBeVisible();
    await expect(page.locator('.sa-patrol-mark').first()).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(bar(page)).toHaveCount(0);
  });
});
