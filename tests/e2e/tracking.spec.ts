import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

test.use({ locale: 'en-US', timezoneId: 'UTC' });

const panel = (page: Page) => page.getByRole('region', { name: 'Untracked and gone' });
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

async function openRoster(page: Page) {
  await page.goto('./?scenario=arena&tracking=mixed');
  await page.getByRole('tab', { name: 'Roster' }).click();
  await expect(panel(page)).toBeVisible();
}

for (const [width, height] of [[390, 844], [1280, 900], [1920, 1000]] as const) {
  test(`FP70-S1 the marks show an emblem and text at ${width} px, fill the page and never scroll sideways`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openRoster(page);
    const gone = panel(page).getByRole('group', { name: 'Gale' });
    await expect(gone.getByText('Gone from Crew')).toBeVisible();
    await expect(gone.locator('[data-emblem="gone"]')).toBeVisible();
    await expect(panel(page).getByText('<b>Isolde</b>')).toBeVisible();
    expect(await sideways(page)).toBeLessThanOrEqual(0);
    const box = (await panel(page).boundingBox())!;
    const whole = (await page.locator('.sa-page').boundingBox())!;
    expect(whole.width - box.width).toBeLessThanOrEqual(64);
    // Every tab uses the window's width, as the Arena does: only the page padding is left at the sides.
    expect(width - whole.width).toBeLessThanOrEqual(64);
  });
}

test('FP70-S2 a bot leaves the Roster and the Arena, and Track again brings it back', async ({ page }) => {
  await openRoster(page);
  const row = page.locator('.sa-roster [data-binding-id]').filter({ hasText: 'Atlas' }).first();
  await row.click();
  await page.getByRole('region', { name: 'Bot detail' }).getByRole('button', { name: 'Untrack' }).click();
  await expect(panel(page).getByRole('group', { name: 'Atlas' }).getByRole('button', { name: 'Track again' })).toBeVisible();
  await expect(row).toHaveCount(0);
  await page.getByRole('tab', { name: 'Arena' }).click();
  await expect(page.getByRole('group', { name: 'Arena map' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Arena map' }).getByRole('button', { name: /Brindle/ }).first()).toBeVisible();
  await expect(page.getByRole('group', { name: 'Arena map' }).getByRole('button', { name: /Atlas/ })).toHaveCount(0);
  await page.getByRole('tab', { name: 'Roster' }).click();
  await panel(page).getByRole('group', { name: 'Atlas' }).getByRole('button', { name: 'Track again' }).click();
  await expect(row).toBeVisible();
  await expect(row).toBeFocused();
});

for (const phone of [false, true]) {
  test.describe(phone ? 'on a touch phone (FP-68)' : 'on a desktop', () => {
    test.use(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });

    test('FP70-S3 a bot with a warband, a fight and a wait leaves with all of them, and the patrols stay', async ({ page }) => {
      const map = page.getByRole('group', { name: 'Arena map' });
      const atlas = map.locator('.sa-token--specter[aria-label^="Atlas"]');
      const waits = page.locator('.sa-needs-you [data-wait]');
      const fights = () => page.locator('.sa-token[data-scene-node="enemy"]').count();
      const patrols = () => page.locator('.sa-patrol-board__summary').innerText();
      await page.goto('./?scenario=arena&tracking=mixed&warbands=crowd&waits=own');
      await expect(atlas).toHaveAttribute('aria-label', /8 helpers/);
      await expect(waits).toHaveCount(1);
      const before = { fights: await fights(), patrols: await patrols() };
      expect(before.fights).toBeGreaterThan(0);

      await page.getByRole('tab', { name: 'Roster' }).click();
      await expect(panel(page).getByText('Gone from Crew').first()).toBeVisible();
      await expect(panel(page).locator('[data-emblem="untracked"]').first()).toBeVisible();
      expect(await sideways(page)).toBeLessThanOrEqual(0);
      if (phone) for (const button of await panel(page).getByRole('button').all()) expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(43.95);
      await page.locator('.sa-roster [data-binding-id]').filter({ hasText: 'Atlas' }).first().click();
      await page.getByRole('region', { name: 'Bot detail' }).getByRole('button', { name: 'Untrack' }).click();
      await expect(panel(page).getByRole('group', { name: 'Atlas' })).toBeVisible();

      await page.getByRole('tab', { name: 'Arena' }).click();
      await expect(map.locator('.sa-token--specter').first()).toBeAttached();
      await expect(atlas).toHaveCount(0);
      await expect(waits).toHaveCount(0);
      await expect(page.getByRole('button', { name: /^Needs you \d/ })).toHaveCount(0);
      await expect(map.locator('.sa-warband')).toHaveCount(1);
      expect(await fights()).toBeLessThan(before.fights);
      expect(await patrols()).toBe(before.patrols);
      expect(await sideways(page)).toBeLessThanOrEqual(0);
    });
  });
}
