import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

test.use({ locale: 'en-US', timezoneId: 'UTC' });

/** When set, the tests write rendered PNGs here, each under 2000 px on both sides (a review aid; CI leaves it unset). */
const SHOTS = process.env.ROSTER_SHOTS_DIR;
const shot = async (target: Page | Locator, name: string) => {
  if (SHOTS === undefined) return;
  mkdirSync(SHOTS, { recursive: true });
  await target.screenshot({ path: `${SHOTS}/${name}.png` });
};

const sectionTab = (page: Page, name: string) => page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name });
const rosterList = (page: Page) => page.getByRole('list', { name: 'Bots' });
const writes = (page: Page) =>
  page.evaluate(() => ((window as unknown as { __specterFixtureCalls?: { method: string; path: string }[] }).__specterFixtureCalls ?? []).filter((call) => call.method !== 'GET'));
const abilities = (page: Page) => page.getByRole('list', { name: 'Abilities' });

/** The first and the twelfth bot wear Vell and Vell II; `fixtureLevels` gives the first level 1 and the twelfth level 6. */
const SCENARIO = 'arena-perf-1';
// Bot 13 is the second Vell (Vi is bot 12), so it carries the level 6.
const LEVELS = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 6].join(',');

async function openRoster(page: Page, query = '') {
  await page.goto(`./?scenario=${SCENARIO}&fixtureLevels=${LEVELS}${query}`);
  await sectionTab(page, 'Roster').click();
  await expect(rosterList(page)).toBeVisible();
}

async function selectVell(page: Page, ordinal: 'Vell' | 'Vell II') {
  await rosterList(page).getByRole('button', { name: new RegExp(`Specter: ${ordinal}$`) }).click();
  await expect(page.getByRole('region', { name: ordinal })).toBeVisible();
}

test.describe('FP-41 the hero-first Roster profile', () => {
  test('RP-1 a level 1 Bot shows its hero first, with Cast, Ultimate and Exalted locked', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openRoster(page);
    await selectVell(page, 'Vell');
    const profile = page.getByRole('region', { name: 'Vell' });
    await expect(profile.getByRole('img', { name: /Vell and a practice target/ })).toBeVisible();
    await expect(profile).toContainText('Level 1');
    await expect(abilities(page).locator('li')).toHaveText(['AttackUnlocked', 'CastUnlocks at Lv. 2', 'UltimateUnlocks at Lv. 5', 'Exalted UltimateUnlocks at Lv. 10']);
    await expect(abilities(page).getByRole('button', { name: 'Cast' })).toBeDisabled();
    await expect(profile.getByRole('button', { name: 'Crew avatar' })).toHaveAttribute('aria-expanded', 'false');
    await expect(profile.getByRole('link', { name: /avatar pack$/ })).toBeHidden();
    await shot(page.getByRole('region', { name: 'Bot detail' }), 'roster-profile-1440');
    await shot(abilities(page), 'ability-bar-locked');
  });

  test('RP-2 two Bots wearing Vell keep their own level and unlocks, and each is its own profile', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openRoster(page);
    await selectVell(page, 'Vell');
    await expect(page.getByRole('region', { name: 'Vell' })).toContainText('Level 1');
    await shot(page.getByRole('region', { name: 'Vell' }), 'same-hero-bot-a-level-1');
    await selectVell(page, 'Vell II');
    const second = page.getByRole('region', { name: 'Vell II' });
    await expect(second).toContainText('Level 6');
    await expect(abilities(page).locator('li')).toHaveText(['AttackUnlocked', 'CastUnlocked', 'UltimateUnlocked', 'Exalted UltimateUnlocks at Lv. 10']);
    await expect(abilities(page).getByRole('button', { name: 'Cast' })).toBeEnabled();
    await shot(second, 'same-hero-bot-b-level-6');
    await shot(abilities(page), 'ability-bar-unlocked');
  });

  test('RP-3 Attack plays at the practice target and writes nothing, and a locked Cast cannot be pressed', async ({ page }) => {
    await openRoster(page);
    await selectVell(page, 'Vell');
    const profile = page.getByRole('region', { name: 'Vell' });
    await profile.getByRole('button', { name: 'Attack' }).click();
    await expect(profile.locator('.sa-hero[data-animation="attack"]')).toHaveCount(1);
    await expect(profile.locator('.sa-hero[data-animation="idle"]')).toHaveCount(1, { timeout: 5_000 });
    expect(await writes(page)).toEqual([]);
    await expect(abilities(page).getByRole('button', { name: 'Cast' })).toBeDisabled();
  });

  test('RP-4 on a 390 px screen the profile fits without sideways scrolling', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openRoster(page);
    await selectVell(page, 'Vell');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await page.getByRole('region', { name: 'Vell' }).scrollIntoViewIfNeeded();
    await shot(page.getByRole('region', { name: 'Bot detail' }), 'roster-profile-390');
  });

  test('RP-5 a keyboard user reaches the ability bar and the Crew avatar button, and focus is visible', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openRoster(page);
    await selectVell(page, 'Vell');
    const attack = abilities(page).getByRole('button', { name: 'Attack' });
    await page.keyboard.press('Shift');
    await attack.focus();
    await expect(attack).toBeFocused();
    const ring = await attack.evaluate((node) => {
      const style = getComputedStyle(node);
      return { outline: style.outlineStyle, shadow: style.boxShadow };
    });
    expect(ring.outline !== 'none' || ring.shadow !== 'none').toBe(true);
    await shot(page.getByRole('region', { name: 'Vell' }), 'keyboard-focus-attack');
    // Cast, Ultimate and Exalted are disabled at level 1, so the next stop is Crew avatar.
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Crew avatar' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('link', { name: /avatar pack$/ })).toBeVisible();
  });

  test('RP-6 a Bot with no Specter shows the assignment offer and no ability bar', async ({ page }) => {
    await page.goto('./?scenario=specters-unassigned');
    await page.locator('dialog[open]').getByRole('button', { name: 'Close' }).click();
    await sectionTab(page, 'Roster').click();
    await rosterList(page).getByRole('button', { name: /^Dune/ }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Dune' })).toBeVisible();
    await page.getByRole('tab', { name: 'Specter', exact: true }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'No Specter yet' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Assign a Specter', exact: true })).toBeVisible();
    await expect(abilities(page)).toHaveCount(0);
  });

  test('RP-7 Browse Specter designs lists the 12 designs as designs, not bots, with a Practice preview and the bots wearing each', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('./?scenario=specters');
    await expect(sectionTab(page, 'Specters')).toHaveCount(0);
    await sectionTab(page, 'Roster').click();
    await page.getByRole('button', { name: 'Browse Specter designs' }).click();
    const designs = page.getByRole('region', { name: 'Specter designs' });
    await expect(designs.getByRole('heading', { level: 2, name: 'Specter designs' })).toBeFocused();
    await expect(designs.getByRole('radio')).toHaveCount(12);
    await expect(designs.getByText('Practice preview', { exact: true })).toBeVisible();
    await expect(designs).not.toContainText(/Level \d/);
    await designs.getByRole('button', { name: /^Bots with this Specter/ }).click();
    await shot(designs, 'designs-subview');
    await designs.getByRole('button', { name: /Show in the Roster$/ }).first().click();
    await expect(rosterList(page)).toBeVisible();
    await expect(page.getByRole('list', { name: 'Abilities' })).toBeVisible();
    await page.getByRole('button', { name: 'Browse Specter designs' }).click();
    await page.getByRole('button', { name: 'Back to bots' }).click();
    await expect(page.getByRole('button', { name: 'Browse Specter designs' })).toBeFocused();
    expect(await writes(page)).toEqual([]);
  });

  test('RP-8 leaving the Arena for a Roster profile and coming back keeps the open inspector and the rail', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('./?scenario=arena');
    await expect(page.getByRole('group', { name: 'Arena map' })).toBeVisible();
    await page.getByRole('button', { name: 'Show Specter rail' }).click();
    await page.getByRole('complementary', { name: 'Specters' }).getByRole('button', { name: /^Atlas/ }).first().click();
    await expect(abilities(page)).toBeVisible();
    await page.getByRole('button', { name: 'View full profile' }).click();
    await expect(sectionTab(page, 'Roster')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('region', { name: 'Bot detail' }).getByRole('list', { name: 'Abilities' })).toBeVisible();
    await sectionTab(page, 'Arena').click();
    await expect(page.getByRole('group', { name: 'Arena map' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Hide Specter rail' })).toBeVisible();
    await expect(page.getByRole('complementary', { name: 'Encounter inspector' })).toBeVisible();
    await expect(abilities(page)).toBeVisible();
  });
});
