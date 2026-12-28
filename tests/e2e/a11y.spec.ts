import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { gotoRoster } from './support';

test.use({ locale: 'en-US', timezoneId: 'UTC' });

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
const SECTIONS = ['Arena', 'Roster', 'Data'] as const;

const sectionTab = (page: Page, name: string) => page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name });
const rosterList = (page: Page) => page.getByRole('list', { name: 'Bots' });

async function open(page: Page, scenario: string) {
  await gotoRoster(page, `./?scenario=${scenario}`);
  await expect(rosterList(page).getByRole('listitem')).toHaveCount(7);
}

/** Violations found inside the app root only; the preview page around it is not the product. */
async function violations(page: Page, rules?: string[]) {
  const builder = new AxeBuilder({ page }).include('.specter-arena-root');
  const result = await (rules === undefined ? builder.withTags(WCAG_TAGS) : builder.withRules(rules)).analyze();
  return result.violations.map((violation) => ({ id: violation.id, targets: violation.nodes.map((node) => node.target.join(' ')) }));
}

test('AX-1 each of the four tabs has no WCAG 2.1 A or AA axe violation', async ({ page }) => {
  await open(page, 'arena');
  for (const section of SECTIONS) {
    await sectionTab(page, section).click();
    await expect(page.getByRole('tabpanel', { name: section })).toBeVisible();
    expect(await violations(page), section).toEqual([]);
  }
});

test('AX-2 selected states have no violation: bot, Specter, and every Arena token', async ({ page }) => {
  test.setTimeout(45_000);
  await open(page, 'arena');
  await rosterList(page).getByRole('button', { name: /^Atlas/ }).click();
  expect(await violations(page), 'bot detail').toEqual([]);
  await page.getByRole('tab', { name: 'Progression' }).click();
  expect(await violations(page), 'progression').toEqual([]);

  await page.getByRole('tab', { name: 'Specter', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Change avatar' })).toBeVisible();
  expect(await violations(page), 'Specter tab of the bot detail').toEqual([]);

  await sectionTab(page, 'Roster').click();
  await page.getByRole('button', { name: 'Browse Specter designs' }).click();
  await expect(page.getByRole('region', { name: 'Specter designs' })).toBeVisible();
  expect(await violations(page), 'Specter designs').toEqual([]);

  await sectionTab(page, 'Arena').click();
  await expect(page.getByRole('group', { name: 'Arena map' })).toBeVisible();
  const tokens = page.locator('[data-scene-node]');
  await expect(tokens.first()).toBeVisible();
  const count = await tokens.count();
  expect(count).toBeGreaterThan(0);
  for (let index = 0; index < count; index += 1) {
    await tokens.nth(index).click();
    expect(await violations(page), `Arena token ${index}`).toEqual([]);
  }
});

test('AX-3 the avatar picker has no violation', async ({ page }) => {
  await open(page, 'specters');
  await rosterList(page).getByRole('button', { name: /^Atlas/ }).click();
  await page.getByRole('tab', { name: 'Specter', exact: true }).click();
  await page.getByRole('button', { name: 'Change avatar' }).click();
  await expect(page.getByRole('radiogroup', { name: 'Portraits' })).toBeVisible();
  expect(await violations(page)).toEqual([]);
});

const outline = (locator: Locator) => locator.evaluate((node) => ({ style: getComputedStyle(node).outlineStyle, width: getComputedStyle(node).outlineWidth }));

test('AX-4 with forced colors on, a keyboard-focused tab, button, link and search box each show an outline', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await open(page, 'arena');
  await sectionTab(page, 'Roster').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowLeft');
  await expect(sectionTab(page, 'Roster')).toBeFocused();
  const focused: Array<[string, Locator]> = [
    ['tab', sectionTab(page, 'Roster')],
    ['search box', page.getByRole('searchbox', { name: 'Search bots by name' })],
    ['row button', rosterList(page).getByRole('button', { name: /^Atlas/ })],
  ];
  for (const [name, locator] of focused) {
    await page.keyboard.press('Escape');
    await locator.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(locator, name).toBeFocused();
    const { style, width } = await outline(locator);
    expect(style, `${name} outline style`).not.toBe('none');
    expect(width, `${name} outline width`).not.toBe('0px');
  }
  await sectionTab(page, 'Arena').click();
  await page.locator('[data-sprite="enemy"]').first().click();
  await page.getByRole('complementary', { name: 'Encounter inspector' }).getByText('Task details', { exact: true }).click();
  const handoff = page.locator('a[data-handoff="open-bots"]');
  await handoff.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(handoff).toBeFocused();
  expect((await outline(handoff)).style).not.toBe('none');
});

test('AX-5 with reduced motion requested, Roster, Specter designs and Arena run no animation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, 'arena');
  for (const section of ['Roster', 'Arena'] as const) {
    await sectionTab(page, section).click();
    await expect(page.getByRole('tabpanel', { name: section })).toBeVisible();
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => document.getAnimations().length), section).toBe(0);
  }
  await sectionTab(page, 'Roster').click();
  await page.getByRole('button', { name: 'Browse Specter designs' }).click();
  await expect(page.getByRole('region', { name: 'Specter designs' })).toBeVisible();
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => document.getAnimations().length), 'Specter designs').toBe(0);
});

test('AX-6 one keyboard-only pass reaches all three tabs and moves focus into each panel', async ({ page }) => {
  await open(page, 'arena');
  const ready: Record<(typeof SECTIONS)[number], Locator> = {
    Roster: rosterList(page),
    Arena: page.getByRole('group', { name: 'Arena map' }),
    Data: page.getByRole('button', { name: 'Pause collection' }),
  };
  await sectionTab(page, 'Arena').click();
  for (const section of SECTIONS) {
    if (section !== 'Arena') await page.keyboard.press('ArrowRight');
    await expect(sectionTab(page, section)).toHaveAttribute('aria-selected', 'true');
    await expect(sectionTab(page, section)).toBeFocused();
    await expect(ready[section]).toBeVisible();
    await page.keyboard.press('Tab');
    const inside = await page.evaluate(() => document.activeElement?.closest('[role="tabpanel"]') !== null);
    expect(inside, `${section}: Tab moves into the panel`).toBe(true);
    await sectionTab(page, section).focus();
  }
  await page.keyboard.press('ArrowRight');
  await expect(sectionTab(page, 'Arena')).toHaveAttribute('aria-selected', 'true');
});

test('AX-7 the Specter designs view and its states have no WCAG 2.1 A or AA axe violation', async ({ page }) => {
  await open(page, 'arena');
  await sectionTab(page, 'Roster').click();
  await page.getByRole('button', { name: 'Browse Specter designs' }).click();
  await expect(page.getByRole('region', { name: 'Specter designs' })).toBeVisible();
  expect(await violations(page), 'default').toEqual([]);
  await page.getByRole('radio', { name: /^Stitch/ }).check();
  await page.getByRole('button', { name: /^Bots with this Specter/ }).click();
  expect(await violations(page), 'holders open').toEqual([]);
  await page.getByRole('radio', { name: /^Tide/ }).check();
  await page.getByRole('button', { name: /^Bots with this Specter/ }).click();
  await expect(page.getByText('No bot holds Tide yet.')).toBeVisible();
  expect(await violations(page), 'a hero nobody holds').toEqual([]);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.getByText('Attack, Cast and Ultimate are off because reduced motion is requested.')).toBeVisible();
  expect(await violations(page), 'reduced motion').toEqual([]);
});

test('AX-9 FP-37 the Specter and task inspectors have no WCAG 2.1 A or AA axe violation, collapsed and with every section open', async ({ page }) => {
  await page.goto('./?scenario=arena');
  await expect(page.getByRole('group', { name: 'Arena map' })).toBeVisible();
  await page.getByRole('button', { name: 'List' }).click();
  const inspector = page.getByRole('complementary', { name: 'Encounter inspector' });
  const openAll = async () => {
    for (const summary of await inspector.locator('summary').all()) await summary.click();
  };
  await page.getByRole('table', { name: 'Specters' }).getByRole('button', { name: 'Atlas', exact: true }).click();
  await expect(inspector.getByRole('heading', { level: 2, name: 'Atlas' })).toBeVisible();
  expect(await violations(page), 'specter inspector, sections closed').toEqual([]);
  await openAll();
  expect(await violations(page), 'specter inspector, sections open').toEqual([]);
  await page.getByRole('table', { name: 'Tasks' }).getByRole('button').first().click();
  await expect(inspector.getByRole('heading', { level: 3, name: 'Task evidence' })).toHaveCount(0);
  expect(await violations(page), 'task inspector, details closed').toEqual([]);
  await openAll();
  await expect(inspector.getByRole('heading', { level: 3, name: 'Task evidence' })).toBeVisible();
  expect(await violations(page), 'task inspector, details open').toEqual([]);
});

test('AX-8 FP-32 the Arena has no WCAG 2.1 A or AA axe violation while the Specters are being summoned', async ({ page }) => {
  await page.goto('./?scenario=arena');
  await expect(page.getByRole('group', { name: 'Arena map' })).toBeVisible();
  await expect(page.locator('.sa-hero__summon').first()).toBeAttached({ timeout: 4000 });
  expect(await violations(page), 'during the entrance').toEqual([]);
});

test('AX-FP65 the Arena with twelve waits and the emblem guide open has no WCAG 2.1 A or AA axe violation (FP-65-AC14, FP-65-AC18)', async ({ page }) => {
  await gotoRoster(page, './?scenario=arena&waits=twelve');
  await sectionTab(page, 'Arena').click();
  await expect(page.getByRole('region', { name: 'Needs you' }).getByRole('button')).toHaveCount(12);
  expect(await violations(page), 'Needs you').toEqual([]);
  await page.getByRole('button', { name: 'What the emblems mean' }).click();
  await expect(page.getByText('A question is waiting for you')).toBeVisible();
  expect(await violations(page), 'emblem guide open').toEqual([]);
});
