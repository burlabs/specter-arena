import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

test.use({ locale: 'en-US', timezoneId: 'UTC', viewport: { width: 1280, height: 900 } });
test.describe.configure({ mode: 'parallel' });

/** When set, the tests write rendered PNGs here, each under 2000 px on both sides (a review aid; CI leaves it unset). */
const SHOTS = process.env.ABILITY_SHOTS_DIR;
const shot = async (target: Page | Locator, name: string) => {
  if (SHOTS === undefined) return;
  mkdirSync(SHOTS, { recursive: true });
  await target.screenshot({ path: `${SHOTS}/${name}.png` });
};
const calls = (page: Page) => page.evaluate(() => (window as unknown as { __specterFixtureCalls: { method: string; path: string }[] }).__specterFixtureCalls);
const levelsFor = (level: number): string => Array.from({ length: 12 }, () => String(level)).join(',');

async function openArena(page: Page, level: number) {
  await page.goto(`./?scenario=arena&fixtureLevels=${levelsFor(level)}`);
  await expect(page.getByRole('group', { name: 'Arena map' })).toBeVisible();
}

/** Every animation each hero on the map plays, sampled from its attribute changes for `ms`. */
async function watchAnimations(page: Page, ms: number): Promise<string[]> {
  return page.evaluate(
    (duration) =>
      new Promise<string[]>((resolve) => {
        const seen = new Set<string>();
        const note = () => document.querySelectorAll('.sa-hero[data-animation]').forEach((node) => seen.add(node.getAttribute('data-animation') ?? ''));
        const observer = new MutationObserver(note);
        observer.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['data-animation'], childList: true });
        note();
        window.setTimeout(() => {
          observer.disconnect();
          resolve([...seen].sort());
        }, duration);
      }),
    ms,
  );
}

async function openInspectorFor(page: Page, name: string) {
  await page.getByRole('button', { name: new RegExp(`^${name}`) }).first().click();
  await expect(page.getByRole('list', { name: 'Abilities' })).toBeVisible();
}

const OBSERVE_MS = 45_000;

test('AB-1 a level 1 Bot attacks only, and its ability row locks Cast, Ultimate and Exalted', async ({ page }) => {
  test.setTimeout(90_000);
  await openArena(page, 1);
  const seen = await watchAnimations(page, 20_000);
  expect(seen).toContain('attack');
  expect(seen).not.toContain('cast');
  expect(seen).not.toContain('ultimate');
  await shot(page.getByRole('group', { name: 'Arena map' }), 'level-01-arena');
  await openInspectorFor(page, 'Atlas');
  const row = page.getByRole('list', { name: 'Abilities' });
  await expect(row.locator('li')).toHaveText(['AttackUnlocked', 'CastUnlocks at Lv. 2', 'UltimateUnlocks at Lv. 5', 'Exalted UltimateUnlocks at Lv. 10']);
  await expect(row.getByRole('button', { name: 'Cast' })).toBeDisabled();
  await expect(row.getByRole('button', { name: 'Ultimate', exact: true })).toBeDisabled();
  await expect(row.getByRole('button', { name: 'Exalted Ultimate' })).toBeDisabled();
  await shot(page.locator('.sa-arena-inspector__body').first(), 'level-01-locked-ability-row');
});

test('AB-2 a level 3 Bot attacks and casts, never plays an Ultimate', async ({ page }) => {
  test.setTimeout(90_000);
  await openArena(page, 3);
  const seen = await watchAnimations(page, 25_000);
  expect(seen).toEqual(expect.arrayContaining(['attack', 'cast']));
  expect(seen).not.toContain('ultimate');
  await shot(page.getByRole('group', { name: 'Arena map' }), 'level-03-arena');
  await openInspectorFor(page, 'Atlas');
  await expect(page.getByRole('list', { name: 'Abilities' }).locator('li')).toHaveText(['AttackUnlocked', 'CastUnlocked', 'UltimateUnlocks at Lv. 5', 'Exalted UltimateUnlocks at Lv. 10']);
  await shot(page.locator('.sa-arena-inspector__body').first(), 'level-03-ability-row');
});

test('AB-3 a level 6 Bot plays its Ultimate over several exchanges', async ({ page }) => {
  test.setTimeout(120_000);
  await openArena(page, 6);
  const seen = await watchAnimations(page, OBSERVE_MS);
  expect(seen).toEqual(expect.arrayContaining(['attack', 'cast', 'ultimate']));
  await shot(page.getByRole('group', { name: 'Arena map' }), 'level-06-arena');
  await openInspectorFor(page, 'Atlas');
  await expect(page.getByRole('list', { name: 'Abilities' }).locator('li')).toHaveText(['AttackUnlocked', 'CastUnlocked', 'UltimateUnlocked', 'Exalted UltimateUnlocks at Lv. 10']);
  await shot(page.locator('.sa-arena-inspector__body').first(), 'level-06-ability-row');
});

test('AB-4 a level 10 Bot keeps the Ultimate, plays no Exalted effect, and its Exalted slot says not available yet', async ({ page }) => {
  test.setTimeout(120_000);
  await openArena(page, 10);
  const seen = await watchAnimations(page, OBSERVE_MS);
  expect(seen).toEqual(expect.arrayContaining(['attack', 'cast', 'ultimate']));
  expect(seen.filter((name) => /exalt/i.test(name))).toEqual([]);
  await shot(page.getByRole('group', { name: 'Arena map' }), 'level-10-arena');
  await openInspectorFor(page, 'Atlas');
  const row = page.getByRole('list', { name: 'Abilities' });
  await expect(row.locator('li')).toHaveText(['AttackUnlocked', 'CastUnlocked', 'UltimateUnlocked', 'Exalted UltimateNot available yet']);
  await expect(row.getByRole('button', { name: 'Exalted Ultimate' })).toBeDisabled();
  await shot(page.locator('.sa-arena-inspector__body').first(), 'level-10-ability-row');
  expect((await calls(page)).filter((call) => call.method !== 'GET')).toEqual([]);
});

test('AB-5 the Specter designs view says Practice preview and offers every implemented ability without any Bot', async ({ page }) => {
  await page.goto('./?scenario=specters');
  await page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Roster' }).click();
  await page.getByRole('button', { name: 'Browse Specter designs' }).click();
  const showcase = page.getByRole('region', { name: 'Specter designs' });
  await expect(showcase.getByText('Practice preview', { exact: true })).toBeVisible();
  await expect(showcase.getByText('Exalted Ultimate: coming later.')).toBeVisible();
  await expect(showcase.getByRole('button', { name: 'Attack' })).toBeEnabled();
  await expect(showcase.getByRole('button', { name: 'Cast' })).toBeEnabled();
  await shot(showcase, 'showcase-preview-only');
  expect((await calls(page)).filter((call) => call.method !== 'GET')).toEqual([]);
});

test('AB-6 a recap says recorded combat uses Attack only, and the inspector shows no level-based abilities', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-25T15:00:00Z'));
  await page.goto(`./?scenario=arena&fixtureLevels=${levelsFor(10)}`);
  await expect(page.getByRole('group', { name: 'Arena map' })).toBeVisible();
  await page.getByRole('group', { name: 'Arena view' }).getByRole('button', { name: 'Today', exact: true }).click();
  await expect(page.getByRole('slider', { name: 'Playback position' })).toBeVisible();
  const footer = page.locator('details.sa-ops');
  await footer.locator(':scope > summary').click();
  await expect(footer.getByText(/Recorded combat uses Attack only/)).toBeVisible();
  await shot(page.getByRole('region', { name: 'Arena', exact: true }), 'recap-attack-only');
  await openInspectorFor(page, 'Atlas');
  await expect(page.getByRole('list', { name: 'Abilities' }).locator('li')).toHaveText(['AttackUnlocked', 'CastNot used in recorded combat', 'UltimateNot used in recorded combat', 'Exalted UltimateNot used in recorded combat']);
  await shot(page.locator('.sa-arena-inspector__body').first(), 'recap-ability-row');
});
