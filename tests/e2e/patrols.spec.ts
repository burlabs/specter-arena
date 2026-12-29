import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

test.use({ locale: 'en-US', timezoneId: 'UTC', viewport: { width: 1280, height: 900 } });

type Call = { method: string; path: string };
const calls = (page: Page) => page.evaluate(() => (window as unknown as { __specterFixtureCalls?: Call[] }).__specterFixtureCalls ?? []);
const scheduleCalls = async (page: Page) => (await calls(page)).filter((call) => call.path.split('?')[0] === '/api/crons');
const navigations = (page: Page) => page.evaluate(() => (window as unknown as { __specterFixtureNavigations?: string[] }).__specterFixtureNavigations ?? []);
const board = (page: Page) => page.getByRole('region', { name: 'Night patrols' });
const marks = (page: Page) => page.locator('.sa-patrol-mark');
const setVisibility = (page: Page, state: 'hidden' | 'visible') =>
  page.evaluate((next) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => next });
    document.dispatchEvent(new Event('visibilitychange'));
  }, state);

const toggle = (page: Page) => board(page).getByRole('button', { name: 'Night patrols' });
const summaryLine = (page: Page) => board(page).locator('.sa-patrol-board__summary');
async function openBoard(page: Page) {
  await toggle(page).click();
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true');
}

async function openArena(page: Page, extra = '') {
  await page.goto(`./?scenario=arena${extra}`);
  await expect(page.getByRole('tab', { name: 'Arena', selected: true })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Arena map' })).toBeVisible();
}

test('P-1 every status shows on the board with its name, trouble first, from 13 or more jobs (FP-67-AC07, AC10, AC14)', async ({ page }) => {
  await openArena(page);
  await expect(board(page)).toBeVisible();
  await openBoard(page);
  const tiles = board(page).locator('.sa-patrol-board__tiles').first().locator('.sa-patrol-tile');
  await expect(tiles.first()).toBeVisible();
  const states = await tiles.locator('.sa-patrol-tile__state').allTextContents();
  const order = ['Down', 'Lost', 'Held', 'Running', 'On watch', 'Resting', 'Unknown', 'Done'];
  expect(states.length).toBeGreaterThanOrEqual(13);
  expect(new Set(states)).toEqual(new Set(order));
  const ranks = states.map((state) => order.indexOf(state));
  expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
  await expect(summaryLine(page)).toContainText('Bot check-ins are not shown here.');
  await expect(page.locator('body')).not.toContainText('SECRET-FIXTURE-do-not-copy');
});

test('P-2 the map draws at most 12 patrols, the board says how many are not drawn, and old failures are one summary line (FP-67-AC11, AC12)', async ({ page }) => {
  await openArena(page);
  await expect(marks(page)).toHaveCount(12);
  await openBoard(page);
  await expect(board(page).getByText('3 patrols are not drawn on the map.')).toBeVisible();
  const summary = board(page).locator('details.sa-patrol-board__old > summary');
  await expect(summary).toHaveText('2 older one-time jobs failed more than a day ago.');
  await expect(board(page).locator('details.sa-patrol-board__old li')).toHaveCount(2);
  await expect(board(page).getByText('Old failure one')).toBeHidden();
  await summary.click();
  await expect(board(page).getByText('Old failure one')).toBeVisible();
});

// Not at phone widths: there the map draws no marks (FP-68-AC13).
for (const [width, height] of [[768, 1024], [1280, 900], [1440, 900]] as const) {
  test(`P-12 nothing covers the middle of any mark at ${width} px (FP-67-AC13, AC18)`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openArena(page);
    await expect(marks(page)).toHaveCount(12);
    await marks(page).first().scrollIntoViewIfNeeded();
    const covered = () =>
      marks(page).evaluateAll((nodes) =>
        nodes.flatMap((node) => {
          const box = node.getBoundingClientRect();
          const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
          return node.contains(top) ? [] : [`${node.getAttribute('aria-label')?.split(',')[0]} under ${top?.getAttribute('class')}`];
        }),
      );
    await expect.poll(covered).toEqual([]);
  });
}

test('P-3 a mark and a tile open the schedule, and the mark names the job and the status (FP-67-AC13, AC14)', async ({ page }) => {
  await openArena(page);
  const first = marks(page).first();
  await expect(first).toHaveAttribute('aria-label', /^.+, Down, .+Opens the schedule in Crew\.$/);
  await first.click();
  await openBoard(page);
  await board(page).locator('.sa-patrol-tile').first().click();
  expect(await navigations(page)).toEqual(['/schedule', '/schedule']);
});

test('P-4 marks join the keyboard order: Tab walks from one mark to the next', async ({ page }) => {
  await openArena(page);
  await marks(page).first().focus();
  await expect(marks(page).first()).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(marks(page).nth(1)).toBeFocused();
});

test('P-5 every call to /api/crons is a GET, and the app writes nothing (FP-67-AC03)', async ({ page }) => {
  await openArena(page);
  await openBoard(page);
  await expect(board(page).locator('.sa-patrol-tile').first()).toBeVisible();
  const schedule = await scheduleCalls(page);
  expect(schedule.length).toBeGreaterThan(0);
  expect(schedule.every((call) => call.method === 'GET')).toBe(true);
  expect((await calls(page)).filter((call) => call.method !== 'GET')).toEqual([]);
});

test('P-6 a refused grant leaves the Arena working and the board says the schedule is not available (FP-67-AC17)', async ({ page }) => {
  await openArena(page, '&schedule=refused');
  await expect(board(page).getByText(/The schedule is not available/)).toBeVisible();
  await expect(marks(page)).toHaveCount(0);
  await expect(page.locator('[data-sprite="specter"]').first()).toBeVisible();
  await expect(summaryLine(page)).toContainText('Bot check-ins are not shown here.');
  await expect(toggle(page)).toHaveCount(0);
});

test('P-7 a hidden tab does not poll the schedule, and a visible one polls every 30 seconds (FP-67-AC15)', async ({ page }) => {
  await page.clock.install();
  await openArena(page);
  await expect(marks(page).first()).toBeVisible();
  const before = (await scheduleCalls(page)).length;
  await setVisibility(page, 'hidden');
  await page.clock.runFor(95_000);
  expect((await scheduleCalls(page)).length).toBe(before);
  await setVisibility(page, 'visible');
  await expect.poll(async () => (await scheduleCalls(page)).length).toBeGreaterThan(before);
  const resumed = (await scheduleCalls(page)).length;
  await page.clock.runFor(31_000);
  await expect.poll(async () => (await scheduleCalls(page)).length).toBeGreaterThan(resumed);
});

test('P-8 with reduced motion no patrol animates (FP-67-AC15)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openArena(page);
  await expect(marks(page).first()).toBeVisible();
  const running = await page.locator('.sa-patrol-mark.sa-patrol--running .sa-patrol-glyph').evaluate((node) => getComputedStyle(node).animationName);
  expect(running).toBe('none');
});

test('P-9 with motion, Running pulses and Pause stills it (FP-67-AC15)', async ({ page }) => {
  await openArena(page);
  const glyph = page.locator('.sa-patrol-mark.sa-patrol--running .sa-patrol-glyph');
  await expect(glyph).toBeVisible();
  expect(await glyph.evaluate((node) => getComputedStyle(node).animationName)).toBe('sa-arena-patrol-pulse');
  await page.getByRole('button', { name: /^Pause/ }).click();
  expect(await glyph.evaluate((node) => getComputedStyle(node).animationName)).toBe('none');
});

test('P-11 the board starts closed with the trouble counts and the check-ins note, opens and closes from the keyboard, and the map keeps its share (F2-1)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openArena(page);
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(summaryLine(page)).toHaveText('Patrols now: 2 down, 1 lost, 2 held, 1 unknown (15 jobs). Bot check-ins are not shown here.');
  await expect(board(page).locator('.sa-patrol-tile')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(900);
  const ratio = await page.evaluate(() => {
    const root = document.querySelector('.specter-arena-root') as HTMLElement;
    const style = getComputedStyle(root);
    const px = (name: string) => Number.parseFloat(style.getPropertyValue(name));
    const box = root.getBoundingClientRect();
    const map = (document.querySelector('.sa-arena-viewport') as HTMLElement).getBoundingClientRect();
    return (map.width * map.height) / ((box.width - px('padding-left') - px('padding-right')) * (box.height - px('padding-top') - px('padding-bottom')));
  });
  expect(ratio).toBeGreaterThanOrEqual(0.74);
  await toggle(page).focus();
  await page.keyboard.press('Enter');
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(board(page).locator('.sa-patrol-board__tiles').first().locator('.sa-patrol-tile')).toHaveCount(13);
  await page.keyboard.press('Space');
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(board(page).locator('.sa-patrol-tile')).toHaveCount(0);
});

test.describe('390 px', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('P-10 the map draws no marks on a phone (FP-68-AC13), tiles are two across, and nothing overflows sideways', async ({ page }) => {
    await openArena(page);
    await expect(page.locator('.sa-patrol-mark').first()).toBeHidden();
    await openBoard(page);
    const tiles = board(page).locator('.sa-patrol-board__tiles').first().locator('> li');
    await tiles.first().scrollIntoViewIfNeeded();
    const [a, b, c] = await Promise.all([0, 1, 2].map((n) => tiles.nth(n).boundingBox()));
    expect(a?.y).toBe(b?.y);
    expect(c?.y ?? 0).toBeGreaterThan(a?.y ?? 0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});
