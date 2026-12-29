import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

// FP-65 T6: the Needs you rescue on the FIXTURE harness. The waits fixture is chosen with `?waits=`.
test.use({ locale: 'en-US', timezoneId: 'UTC', viewport: { width: 1360, height: 900 } });

const NOW = new Date('2026-11-25T15:00:00Z');
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

async function openArena(page: Page, waits: string) {
  await page.clock.setFixedTime(NOW);
  await page.goto(`./?scenario=arena&waits=${waits}`);
  await expect(page.getByRole('tab', { name: 'Arena', selected: true })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Arena map' })).toBeVisible();
}

const panel = (page: Page) => page.getByRole('region', { name: 'Needs you' });
const navigations = (page: Page) => page.evaluate(() => (window as unknown as { __specterFixtureNavigations?: string[] }).__specterFixtureNavigations ?? []);

test('W-1 nothing waits: no Needs you panel, and the emblem guide is closed', async ({ page }) => {
  await openArena(page, 'none');
  await expect(panel(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'What the emblems mean' })).toHaveAttribute('aria-expanded', 'false');
});

test('W-2 an own-chat wait binds the Specter and its row opens that exact chat (FP-65-AC08)', async ({ page }) => {
  await openArena(page, 'own');
  const row = panel(page).getByRole('button', { name: /^Atlas\s*Needs approval\s*7 min$/ });
  await expect(row).toBeVisible();
  await expect(page.locator('.sa-token--specter .sa-bound__tag')).toHaveCount(1);
  await row.click();
  expect(await navigations(page)).toEqual(['/chat?sid=member-bot1-0123456789ab.memory-bot1']);
});

test('W-3 a helper wait draws a bound wisp and its row opens the helper chat', async ({ page }) => {
  await openArena(page, 'helper');
  const row = panel(page).getByRole('button', { name: /^Brindle\s*Helper has a question\s*2 min$/ });
  await expect(row).toBeVisible();
  await expect(page.locator('.sa-token--specter .sa-wisp')).toHaveCount(1);
  await row.click();
  expect(await navigations(page)).toEqual(['/chat?sid=chat-2-1794779970']);
});

test('W-4 twelve waits: twelve buttons, longest first, the first past five minutes filled, reachable by keyboard', async ({ page }) => {
  await openArena(page, 'twelve');
  const rows = panel(page).getByRole('button');
  await expect(rows).toHaveCount(12);
  const times = await panel(page).locator('.sa-needs-you__time').allTextContents();
  expect(times[0]).toBe('12 min');
  expect(times[11]).toBe('1 min');
  await expect(panel(page).locator('.sa-needs-you__row.sa-is-hot')).toHaveCount(1);
  await expect(rows.first()).toHaveClass(/sa-is-hot/);
  await rows.first().focus();
  await page.keyboard.press('Tab');
  await expect(rows.nth(1)).toBeFocused();
  await page.keyboard.press('Enter');
  expect((await navigations(page)).length).toBe(1);
  expect(await new AxeBuilder({ page }).include('.sa-needs-you').withTags(WCAG_TAGS).analyze().then((r) => r.violations.map((v) => v.id))).toEqual([]);
});

test('W-5 reduced motion: the bound Specter is a static mark with the same words (FP-65-AC13)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openArena(page, 'own');
  await expect(page.locator('.sa-arena-scene')).toHaveClass(/sa-is-static/);
  const tag = page.locator('.sa-token--specter .sa-bound__tag');
  await expect(tag).toHaveAttribute('data-elapsed', '7 min');
  expect(await tag.evaluate((node) => getComputedStyle(node, '::after').content)).toBe('"7 min"');
  const animation = await page.locator('.sa-bound__chain').first().evaluate((node) => getComputedStyle(node).animationName);
  expect(animation).toBe('none');
  await expect(panel(page).getByRole('button', { name: /^Atlas\s*Needs approval\s*7 min$/ })).toBeVisible();
});

test('W-6 the emblem guide opens by keyboard over the page and moves nothing (FP-65-AC19)', async ({ page }) => {
  await openArena(page, 'own');
  const button = page.getByRole('button', { name: 'What the emblems mean' });
  const mapBefore = await page.getByRole('group', { name: 'Arena map' }).boundingBox();
  const buttonBefore = await button.boundingBox();
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByText('A tool call is waiting for you')).toBeVisible();
  expect(await page.getByRole('group', { name: 'Arena map' }).boundingBox()).toEqual(mapBefore);
  expect(await button.boundingBox()).toEqual(buttonBefore);
  expect(await new AxeBuilder({ page }).include('.sa-emblem-guide').withTags(WCAG_TAGS).analyze().then((r) => r.violations.map((v) => v.id))).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await expect(button).toBeFocused();
});

for (const width of [1360, 1920, 2560]) {
  test(`W-7 the Arena page fills the width at ${width} px with only the page padding at the sides (FP-65-AC20)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    await openArena(page, 'none');
    const box = await page.locator('.sa-page').first().evaluate((node) => {
      const rect = node.getBoundingClientRect();
      return { left: rect.left, right: document.documentElement.clientWidth - rect.right, width: rect.width };
    });
    expect(box.left).toBeLessThanOrEqual(48);
    expect(box.right).toBeLessThanOrEqual(48);
    expect(Math.abs(box.left - box.right)).toBeLessThanOrEqual(1);
    expect(box.width).toBeGreaterThan(width - 100);
  });
}
