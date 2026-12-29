import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

test.use({ locale: 'en-US', timezoneId: 'UTC' });

const FORBIDDEN = /\b(idle|healthy|available)\b/i;
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

const sectionTab = (page: Page, name: string) => page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name });
const dialog = (page: Page) => page.locator('dialog[open]');
const showcase = (page: Page) => page.getByRole('region', { name: 'Specter designs' });
const rosterList = (page: Page) => page.getByRole('list', { name: 'Bots' });
const writes = (page: Page) =>
  page.evaluate(() => ((window as unknown as { __specterFixtureCalls?: { method: string; path: string }[] }).__specterFixtureCalls ?? []).filter((call) => call.method !== 'GET'));

/** The Arena is the landing tab, so a scenario opens on it; this goes on to the tab asked for. */
async function open(page: Page, scenario: string, tab: 'Roster' | 'Specters' | 'Arena' = 'Roster') {
  await page.goto(`./?scenario=${scenario}`);
  await expect(sectionTab(page, tab === 'Specters' ? 'Roster' : tab)).toBeVisible();
  await sectionTab(page, tab === 'Specters' ? 'Roster' : tab).click();
  if (tab === 'Specters') await page.getByRole('button', { name: 'Browse Specter designs' }).click();
}

async function violations(page: Page, include = '.specter-arena-root') {
  const result = await new AxeBuilder({ page }).include(include).withTags(WCAG_TAGS).analyze();
  return result.violations.map((violation) => ({ id: violation.id, targets: violation.nodes.map((node) => node.target.join(' ')) }));
}

test.describe('the walkthrough', () => {
  test('opens by itself over the Arena, and a keyboard-only user assigns, skips, randomizes and finishes', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto('./?scenario=specters-unassigned');
    await expect(dialog(page)).toBeVisible();
    await expect(sectionTab(page, 'Arena')).toHaveAttribute('aria-selected', 'true');
    const heading = dialog(page).getByRole('heading', { level: 2 });
    await expect(heading).toHaveText('Choose a Specter for Dune');
    await expect(heading).toBeFocused();
    await expect(dialog(page).getByText('Step 1 of 4')).toBeVisible();
    await expect(dialog(page).getByText('A bot keeps its Specter once assigned.')).toBeVisible();

    await page.keyboard.press('Tab');
    await expect(dialog(page).getByRole('radio', { name: /^Rattle/ })).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(dialog(page).getByRole('radio', { name: /^Ember/ })).toBeChecked();
    await page.keyboard.press('Tab');
    await expect(dialog(page).getByRole('button', { name: 'Assign Ember' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(heading).toHaveText('Choose a Specter for Ember');
    await expect(dialog(page).getByText('Step 2 of 4')).toBeVisible();

    await dialog(page).getByRole('button', { name: 'Skip for now' }).focus();
    await page.keyboard.press('Enter');
    await expect(heading).toHaveText('Choose a Specter for Fenn');
    await dialog(page).getByRole('button', { name: 'Randomize all unassigned' }).focus();
    await page.keyboard.press('Enter');
    await expect(heading).toHaveText('Specters assigned');
    await expect(dialog(page).getByRole('status')).toHaveText('4 assigned, 0 skipped');
    await expect(dialog(page).getByRole('button', { name: 'Done' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dialog(page)).toHaveCount(0);
    expect(errors).toEqual([]);

    const posted = (await writes(page)).map((call) => call.path.split('/').slice(-2).join('/'));
    expect(posted).toHaveLength(4);
    expect(posted.every((tail) => tail.endsWith('/hero'))).toBe(true);
  });

  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ]) {
    test(`stays centred under a host stylesheet that resets margins, at ${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto('./?scenario=specters-unassigned');
      await expect(dialog(page)).toBeVisible();
      // Crew's global reset removes the margin the browser gives a modal dialog; the preview page has no such host CSS.
      await page.addStyleTag({ content: '* { margin: 0; padding: 0; }' });
      const box = await dialog(page).boundingBox();
      expect(box).not.toBeNull();
      const { x, y, width, height } = box!;
      expect(Math.abs(x + width / 2 - viewport.width / 2)).toBeLessThanOrEqual(4);
      expect(Math.abs(y + height / 2 - viewport.height / 2)).toBeLessThanOrEqual(4);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(x + width).toBeLessThanOrEqual(viewport.width);
      expect(y + height).toBeLessThanOrEqual(viewport.height);
    });
  }

  test('keeps focus out of the page behind it, and Escape closes it and remembers the bots, so a reload does not reopen it', async ({ page }) => {
    await page.goto('./?scenario=specters-unassigned');
    await expect(dialog(page)).toBeVisible();
    for (let press = 0; press < 14; press += 1) {
      await page.keyboard.press('Tab');
      // A native modal dialog makes the page behind it inert. Past its last control, focus leaves for the browser's own controls (activeElement is then the body).
      const inside = await page.evaluate(() => document.activeElement === document.body || document.activeElement?.closest('dialog') !== null);
      expect(inside, `Tab ${press}`).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toHaveCount(0);
    const stored = await page.evaluate(() => window.localStorage.getItem('specter-arena:onboarding:v1'));
    expect(JSON.parse(stored ?? 'null')).toMatchObject({ v: 1 });
    expect(stored ?? '').not.toMatch(/Dune|Ember|Fenn/);
    await page.reload();
    await expect(sectionTab(page, 'Arena')).toBeVisible();
    await page.waitForTimeout(400);
    await expect(dialog(page)).toHaveCount(0);
    await sectionTab(page, 'Roster').click();
    await page.getByRole('button', { name: 'Browse Specter designs' }).click();
    await expect(page.getByRole('button', { name: 'Assign Specters (4)' })).toBeVisible();
    await page.getByRole('button', { name: 'Assign Specters (4)' }).click();
    await expect(dialog(page).getByText('Step 1 of 4')).toBeVisible();
  });

  test('"Randomize all unassigned" on the first step gives every bot a different hero, and the Roster shows them', async ({ page }) => {
    await page.goto('./?scenario=specters-all-unassigned');
    await expect(dialog(page).getByText('Step 1 of 7')).toBeVisible();
    await dialog(page).getByRole('button', { name: 'Randomize all unassigned' }).click();
    await expect(dialog(page).getByRole('status')).toHaveText('7 assigned, 0 skipped');
    await dialog(page).getByRole('button', { name: 'Done' }).click();
    await sectionTab(page, 'Roster').click();
    const lines = await rosterList(page).locator('.sa-row__specter').allTextContents();
    expect(lines).toHaveLength(7);
    expect(new Set(lines).size).toBe(7);
    await expect(rosterList(page).getByText('No Specter yet')).toHaveCount(0);
  });

  test('says why when the backend refuses, and stays on the step', async ({ page }) => {
    await page.goto('./?scenario=specters-assign-fail');
    await dialog(page).getByRole('button', { name: /^Assign / }).click();
    await expect(dialog(page).getByRole('alert')).toHaveText("The app's database is unavailable. Nothing was changed.");
    await expect(dialog(page).getByRole('heading', { level: 2 })).toHaveText('Choose a Specter for Dune');
    await dialog(page).getByRole('button', { name: 'Randomize all unassigned' }).click();
    await expect(dialog(page).getByRole('status')).toHaveText('0 assigned, 0 skipped, 4 could not be assigned');
  });

  test('has no axe violation on a step or on the summary, and the focused hero and buttons show an outline with forced colors', async ({ page }) => {
    await page.goto('./?scenario=specters-unassigned');
    await expect(dialog(page)).toBeVisible();
    expect(await violations(page), 'step').toEqual([]);
    expect(await violations(page, 'dialog'), 'step, dialog only').toEqual([]);
    await dialog(page).getByRole('button', { name: 'Randomize all unassigned' }).click();
    await expect(dialog(page).getByRole('heading', { level: 2 })).toHaveText('Specters assigned');
    expect(await violations(page), 'summary').toEqual([]);

    await page.emulateMedia({ forcedColors: 'active' });
    await page.goto('./?scenario=specters-all-unassigned');
    const radio = dialog(page).getByRole('radio').first();
    await expect(dialog(page).getByRole('heading', { level: 2 })).toBeFocused();
    await expect(radio).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(radio).toBeFocused();
    const outline = await radio.locator('xpath=ancestor::label[1]').evaluate((node) => ({ style: getComputedStyle(node).outlineStyle, width: getComputedStyle(node).outlineWidth }));
    expect(outline.style).not.toBe('none');
    expect(outline.width).not.toBe('0px');
    const skip = dialog(page).getByRole('button', { name: 'Skip for now' });
    await skip.focus();
    expect((await skip.evaluate((node) => getComputedStyle(node).outlineStyle))).not.toBe('none');
  });

  test('at 390 px the dialog fits and the page does not scroll sideways', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('./?scenario=specters-unassigned');
    await expect(dialog(page)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    const box = await dialog(page).boundingBox();
    expect(box?.x).toBeGreaterThanOrEqual(0);
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(390);
    await expect(dialog(page).getByRole('button', { name: 'Close' })).toBeVisible();
    await dialog(page).getByRole('button', { name: 'Close' }).scrollIntoViewIfNeeded();
    expect(await violations(page), 'at 390').toEqual([]);
  });

  test('is never opened by the scenarios that have no unassigned bot', async ({ page }) => {
    for (const scenario of ['default', 'specters', 'arena', 'specters-none']) {
      await page.goto(`./?scenario=${scenario}`);
      await expect(sectionTab(page, 'Arena')).toBeVisible();
      await page.waitForTimeout(300);
      await expect(dialog(page), scenario).toHaveCount(0);
    }
  });
});

test.describe('the Roster and the bot detail', () => {
  test('rows show the hero or "No Specter yet" with Assign, and Assign opens the walkthrough on that bot', async ({ page }) => {
    await page.goto('./?scenario=specters-unassigned');
    await dialog(page).getByRole('button', { name: 'Close' }).click();
    await sectionTab(page, 'Roster').click();
    await expect(rosterList(page).getByText('Specter: Vell', { exact: true })).toBeVisible();
    await expect(rosterList(page).getByText('No Specter yet')).toHaveCount(4);
    await expect(rosterList(page).getByRole('button', { name: /^Assign a Specter to/ })).toHaveCount(4);
    await rosterList(page).getByRole('button', { name: 'Assign a Specter to Fenn' }).click();
    await expect(dialog(page).getByRole('heading', { level: 2 })).toHaveText('Choose a Specter for Fenn');
    await dialog(page).getByRole('button', { name: /^Assign / }).click();
    await expect(dialog(page).getByText('Step 2 of 4')).toBeVisible();
  });

  test('the Specter tab of a bot offers Assign when it has none, and the hero, avatar and XP when it has one', async ({ page }) => {
    await page.goto('./?scenario=specters-unassigned');
    await dialog(page).getByRole('button', { name: 'Close' }).click();
    await sectionTab(page, 'Roster').click();
    await rosterList(page).getByRole('button', { name: /^Dune/ }).click();
    await page.getByRole('tab', { name: 'Specter', exact: true }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'No Specter yet' })).toBeVisible();
    await page.getByRole('button', { name: 'Assign a Specter', exact: true }).click();
    await expect(dialog(page).getByRole('heading', { level: 2 })).toHaveText('Choose a Specter for Dune');
    await dialog(page).getByRole('button', { name: 'Close' }).click();
    await rosterList(page).getByRole('button', { name: /^Atlas/ }).click();
    await page.getByRole('tab', { name: 'Specter', exact: true }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Vell' })).toBeVisible();
    await expect(page.getByRole('tabpanel').locator('dd', { hasText: 'Calm and a little formal.' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Change avatar' })).toBeVisible();
  });

  test('a keyboard-only journey changes the avatar from the bot detail and lands on the hero heading', async ({ page }) => {
    await open(page, 'specters');
    await rosterList(page).getByRole('button', { name: /^Atlas/ }).focus();
    await page.keyboard.press('Enter');
    await page.getByRole('tab', { name: 'Specter', exact: true }).focus();
    await page.keyboard.press('Enter');
    const change = page.getByRole('button', { name: 'Change avatar' });
    await change.focus();
    await page.keyboard.press('Enter');
    const gallery = page.getByRole('radiogroup', { name: 'Portraits' });
    await expect(gallery).toBeVisible();
    await gallery.getByRole('radio', { name: /Tide portrait/ }).check();
    await page.getByRole('button', { name: 'Apply' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 2, name: 'Vell' })).toBeFocused();
    await expect(gallery).toHaveCount(0);
    await expect(page.locator('.sa-portrait--lg img.sa-portrait__img')).toBeVisible();
  });

  test('the avatar picker applies a bundled portrait, resets to the hero portrait and explains a bad upload', async ({ page }) => {
    await open(page, 'specters');
    await rosterList(page).getByRole('button', { name: /^Atlas/ }).click();
    await page.getByRole('tab', { name: 'Specter', exact: true }).click();
    await page.getByRole('button', { name: 'Change avatar' }).click();
    const gallery = page.getByRole('radiogroup', { name: 'Portraits' });
    await expect(gallery.getByRole('radio')).toHaveCount(13);
    await expect(page.getByRole('button', { name: 'Apply' })).toBeDisabled();
    await gallery.getByRole('radio', { name: /Teal|Tide portrait/ }).first().check();
    await page.getByRole('button', { name: 'Apply' }).click();
    await expect(gallery).toHaveCount(0);
    await expect(page.locator('.sa-portrait--lg img.sa-portrait__img')).toBeVisible();
    await page.getByRole('button', { name: 'Change avatar' }).click();
    await page.getByRole('radio', { name: /Use the hero portrait/ }).check();
    await page.getByRole('button', { name: 'Apply' }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Vell' })).toBeFocused();
    await page.getByRole('button', { name: 'Change avatar' }).click();
    await page.getByLabel(/^Upload a PNG/).setInputFiles({ name: 'notes.png', mimeType: 'image/png', buffer: Buffer.from('this is not a png') });
    await expect(page.getByRole('alert')).toHaveText('That file is not a valid PNG image the app can use.');
  });

  test('no control edits the hero name or personality', async ({ page }) => {
    await open(page, 'specters');
    await rosterList(page).getByRole('button', { name: /^Atlas/ }).click();
    await page.getByRole('tab', { name: 'Specter', exact: true }).click();
    const panel = page.getByRole('tabpanel', { name: 'Specter' });
    await expect(panel.getByRole('button')).toHaveText(['Change avatar']);
    await expect(panel.locator('input[type=text], textarea')).toHaveCount(0);
    await expect(panel).toContainText('Calm and a little formal.');
  });

  test('every bot row shows its hero name after the bot name, and never idle, healthy or available', async ({ page }) => {
    await open(page, 'specters');
    for (const hero of ['Vell', 'Stitch', 'Reeve', 'Rattle', 'Ember', 'Shard', 'Poly']) await expect(rosterList(page).getByText(`Specter: ${hero}`, { exact: true })).toBeVisible();
    await expect(rosterList(page).locator('img.sa-portrait__img')).toHaveCount(7);
    const sources = await rosterList(page).locator('img.sa-portrait__img').evaluateAll((images) => images.map((image) => image.getAttribute('src')));
    expect(new Set(sources).size).toBe(7);
    expect((await page.locator('.specter-arena-root').textContent()) ?? '').not.toMatch(FORBIDDEN);
  });

  test('a twelfth bot shows the second hero ordinal', async ({ page }) => {
    await open(page, 'arena-perf-1');
    await expect(rosterList(page).getByText('Specter: Vell II', { exact: true })).toBeVisible();
    await expect(rosterList(page).getByText('Specter: Tide II', { exact: true })).toBeVisible();
  });

  test('a portrait that fails to load falls back to a labelled token', async ({ page }) => {
    await open(page, 'asset-failed');
    await rosterList(page).getByRole('button', { name: /^Atlas/ }).click();
    await page.getByRole('tab', { name: 'Specter', exact: true }).click();
    await expect(page.getByText('Portrait could not be loaded. Showing a placeholder token.')).toBeVisible();
  });
});

test.describe('the showcase', () => {
  test('shows the 12 heroes, the first held one large with its epithet and personality, and the holders flyout opens the Roster on that bot', async ({ page }) => {
    await open(page, 'specters', 'Specters');
    await expect(showcase(page)).toBeVisible();
    await expect(showcase(page).getByRole('radiogroup', { name: 'Heroes' }).getByRole('radio')).toHaveCount(12);
    await expect(showcase(page).getByRole('radio', { name: 'Vell held by 1' })).toBeChecked();
    await expect(showcase(page).getByRole('radio', { name: 'Tide not held yet' })).toBeVisible();
    await expect(showcase(page).getByRole('heading', { level: 3 })).toHaveText('Vell');
    await expect(showcase(page).getByText('The caped one with the golden clasp')).toBeVisible();

    const stage = showcase(page).locator('.sa-showcase__stage');
    const sprite = stage.locator('img.sa-hero__img');
    await expect(sprite).toBeVisible();
    expect(await sprite.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(512);
    // FP-24: zoomed out so every effect fits (the stage is sized from the measured effect extent); the sprite is still large.
    const box = await sprite.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(100);
    expect(box?.height).toBeGreaterThanOrEqual(100);
    await expect(stage.getByText('Practice target, for show')).toBeVisible();
    await expect(stage.locator('[data-animation]')).toHaveAttribute('data-animation', 'idle');

    const toggle = showcase(page).getByRole('button', { name: 'Bots with this Specter (1)' });
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await showcase(page).getByRole('button', { name: /^Atlas .*Show in the Roster$/ }).click();
    await expect(sectionTab(page, 'Roster')).toHaveAttribute('aria-selected', 'true');
    const row = rosterList(page).getByRole('button', { name: /^Atlas/ });
    await expect(row).toHaveAttribute('aria-current', 'true');
    await expect(row).toBeFocused();
    await expect(page.getByRole('region', { name: 'Bot detail' }).getByRole('heading', { level: 2, name: 'Atlas' })).toBeVisible();
  });

  test('offers the chosen hero\u2019s avatar pack as a link and calls nothing', async ({ page }) => {
    await open(page, 'specters', 'Specters');
    const link = showcase(page).getByRole('link', { name: 'Download Vell\u2019s avatar pack' });
    await expect(link).toBeHidden();
    await showcase(page).getByRole('button', { name: 'Crew avatar' }).click();
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute('href', 'https://github.com/burlabs/specter-arena/blob/main/avatar-packs/packs/specters-vell.pack.json');
    await expect(showcase(page).getByText('Use this Specter as your Crew avatar: download its avatar pack, then in Crew open Avatar → Customize → Library → Import.')).toBeVisible();
    await showcase(page).getByRole('radio', { name: /^bur/ }).check();
    await expect(showcase(page).getByRole('link', { name: 'Download bur\u2019s avatar pack' })).toHaveAttribute('href', /specters-bur\.pack\.json$/);
    await expect(showcase(page).locator('.sa-showcase__pack code')).toHaveText(/specters-bur\.pack\.json$/);
    await showcase(page).getByRole('radio', { name: /^Vi/ }).check();
    await expect(showcase(page).getByRole('link', { name: 'Download Vi\u2019s avatar pack' })).toHaveAttribute('href', /specters-vi\.pack\.json$/);
    expect(await writes(page)).toEqual([]);
    const requested = await page.evaluate(() => ((window as unknown as { __specterFixtureCalls?: { path: string }[] }).__specterFixtureCalls ?? []).map((call) => call.path));
    expect(requested.filter((path) => path.includes('appearances'))).toEqual([]);
  });

  test('Attack and Cast play once and return to idle, and nothing is written', async ({ page }) => {
    await open(page, 'specters', 'Specters');
    const stage = showcase(page).locator('.sa-showcase__stage');
    const state = stage.locator('[data-animation]');
    await showcase(page).getByRole('button', { name: 'Attack' }).click();
    await expect(state).toHaveAttribute('data-animation', 'attack');
    await expect(stage.locator('.sa-hero__fx')).toHaveCount(1);
    await expect(state).toHaveAttribute('data-animation', 'idle');
    await showcase(page).getByRole('radio', { name: /^Stitch/ }).check();
    await showcase(page).getByRole('button', { name: 'Cast' }).click();
    await expect(state).toHaveAttribute('data-animation', 'cast');
    await expect(state).toHaveAttribute('data-animation', 'idle');
    expect(await writes(page)).toEqual([]);
    expect((await page.locator('.specter-arena-root').textContent()) ?? '').not.toMatch(FORBIDDEN);
  });

  test('FP-31 Ultimate plays once for each of the 11 heroes that have an Ultimate, returns to idle, ignores a second press while it plays, and writes nothing', async ({ page }) => {
    test.setTimeout(150_000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const sheetRequests: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/ultimates/')) sheetRequests.push(request.url());
    });
    await open(page, 'specters', 'Specters');
    const stage = showcase(page).locator('.sa-showcase__stage');
    const state = stage.locator('[data-animation]');
    const ultimate = showcase(page).getByRole('button', { name: 'Ultimate', exact: true });
    for (const [hero, name] of [['vell', 'Veil Lance'], ['stitch', 'Rewire Bolt'], ['reeve', 'Soul Crescent'], ['rattle', 'Gravebone Bolt'], ['ember', 'Cinder Comet'], ['shard', 'Prism Spear'], ['poly', 'Mind Pulse'], ['tide', 'Undertow Orb'], ['lume', 'Beacon Comet'], ['moss', 'Spore Swarm'], ['bur', 'Avalanche Shard']] as const) {
      await showcase(page).locator(`input[value="${hero}"]`).check({ force: true });
      await expect(showcase(page).getByText(`Ultimate: ${name}`)).toBeVisible();
      await expect(ultimate).toBeEnabled({ timeout: 5000 });
      await page.evaluate(() => {
        const stageElement = document.querySelector('.sa-showcase__stage')!;
        const w = window as unknown as { __hit?: { strong: boolean; mag: string; ultimateFlash: boolean; heroEnded: boolean } | null };
        w.__hit = null;
        const look = () => {
          const minion = stageElement.querySelector<HTMLElement>('.sa-minion.sa-is-hit');
          if (minion !== null && w.__hit === null) w.__hit = { strong: minion.classList.contains('sa-is-strong'), mag: minion.style.getPropertyValue('--sa-recoil-mag'), ultimateFlash: minion.querySelector('.sa-minion-impact--ultimate') !== null, heroEnded: stageElement.querySelector('[data-animation="ultimate"]') === null };
        };
        new MutationObserver(look).observe(stageElement, { subtree: true, attributes: true, childList: true });
      });
      await ultimate.click();
      await expect(state).toHaveAttribute('data-animation', 'ultimate');
      await expect(stage.locator('.sa-ult')).toHaveCount(1);
      await expect(stage.locator('.sa-ult')).toHaveAttribute('data-ultimate', hero);
      await ultimate.click({ force: true });
      await expect(stage.locator('.sa-ult')).toHaveCount(1);
      await expect(stage.locator('.sa-ult')).toHaveCount(0, { timeout: 4000 });
      expect(await page.evaluate(() => (window as unknown as { __hit: unknown }).__hit), `${hero}: the practice target was hit with Ultimate power while the layer played`).toEqual({ strong: true, mag: '2.6', ultimateFlash: true, heroEnded: true });
      await expect(ultimate).toHaveAttribute('aria-disabled', 'false', { timeout: 4000 });
      await expect(state).toHaveAttribute('data-animation', 'idle');
    }
    expect(sheetRequests.length).toBeGreaterThanOrEqual(55);
    expect(new Set(sheetRequests.map((url) => url.split('/').pop())).size).toBe(55);
    expect(errors).toEqual([]);
    expect(await writes(page)).toEqual([]);
    expect((await page.locator('.specter-arena-root').textContent()) ?? '').not.toMatch(FORBIDDEN);
    // The neutral "Not available yet" copy contains a word the FORBIDDEN check bans, so Vi is checked after it.
    // Vi has no Ultimate yet: the control is off, says so, and no Vi sheet is requested.
    await showcase(page).locator('input[value="vi"]').check({ force: true });
    await expect(ultimate).toBeDisabled();
    await expect(showcase(page).getByText('Not available yet')).toBeVisible();
    expect(sheetRequests.filter((url) => url.includes('/ultimates/vi-'))).toEqual([]);
  });

  test('FP-31 the Ultimate sheets are loaded for the chosen hero only, never at page load', async ({ page }) => {
    const requested: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/ultimates/')) requested.push(request.url().split('/').pop() ?? '');
    });
    await page.goto('./?scenario=specters');
    await expect(sectionTab(page, 'Arena')).toBeVisible();
    await page.waitForTimeout(500);
    expect(requested).toEqual([]);
    await sectionTab(page, 'Roster').click();
    await page.getByRole('button', { name: 'Browse Specter designs' }).click();
    await expect(showcase(page).getByRole('button', { name: 'Ultimate', exact: true })).toBeEnabled({ timeout: 5000 });
    expect(requested.sort()).toEqual(['charge', 'dissipate', 'flight', 'impact', 'launch'].map((phase) => `vell-${phase}.webp`).sort());
  });

  test('FP-31 with one sheet missing the Ultimate button stays off, says why, and Attack and Cast still work', async ({ page }) => {
    await page.route('**/ultimates/vell-impact.webp', (route) => route.fulfill({ status: 404, body: 'missing' }));
    await open(page, 'specters', 'Specters');
    const ultimate = showcase(page).getByRole('button', { name: 'Ultimate', exact: true });
    await expect(showcase(page).getByText(/The Ultimate art could not be loaded/)).toBeVisible({ timeout: 5000 });
    await expect(ultimate).toBeDisabled();
    await showcase(page).getByRole('button', { name: 'Attack', exact: true }).click();
    await expect(showcase(page).locator('[data-animation]')).toHaveAttribute('data-animation', 'attack');
    await expect(showcase(page).locator('.sa-ult')).toHaveCount(0);
  });

  for (const width of [1440, 390]) {
    test(`FP-24 at ${width} px every hero's attack, cast and Ultimate stay inside the stage, and the practice target is inside too`, async ({ page }) => {
      test.setTimeout(240_000);
      await page.setViewportSize({ width, height: 900 });
      await open(page, 'specters', 'Specters');
      const stage = showcase(page).locator('.sa-showcase__stage');
      for (const hero of ['vell', 'stitch', 'reeve', 'rattle', 'ember', 'shard', 'poly', 'tide', 'lume', 'moss', 'bur', 'vi']) {
        await showcase(page).locator(`input[value="${hero}"]`).check({ force: true });
        // Vi has no Ultimate yet, so only Attack and Cast are measured for it.
        for (const kind of hero === 'vi' ? ['Attack', 'Cast'] : ['Attack', 'Cast', 'Ultimate']) {
          await expect(showcase(page).getByRole('button', { name: kind, exact: true })).toHaveAttribute('aria-disabled', 'false', { timeout: 4000 });
          await expect(showcase(page).getByRole('button', { name: kind, exact: true })).toBeEnabled({ timeout: 5000 });
          const watchMs = kind === 'Ultimate' ? 2300 : 1400;
          await page.evaluate((watch) => {
            const w = window as unknown as { __out: number; __what: string };
            w.__out = 0;
            w.__what = '';
            const t0 = performance.now();
            const tick = () => {
              const box = document.querySelector('.sa-showcase__stage')!.getBoundingClientRect();
              for (const el of document.querySelectorAll('.sa-showcase__stage *')) {
                // A sheet's canvas holds every frame side by side; the sheet clips it to the one frame on show.
                if (el.parentElement?.classList.contains('sa-ult__sheet')) continue;
                const r = el.getBoundingClientRect();
                if (r.width === 0 || r.height === 0) continue;
                // A sheet's box is three sprites wide and mostly transparent margin; the kit guarantees no painted pixel touches a frame edge, and the stage clips the margin.
                const margin = el.classList.contains('sa-ult__sheet') ? 0.2 * r.width : 0;
                const over = Math.max(box.left - r.left, r.right - box.right, box.top - r.top, r.bottom - box.bottom) - margin;
                if (over > w.__out) {
                  w.__out = over;
                  w.__what = `${el.getAttribute('class') ?? el.tagName} ${JSON.stringify([r.left, r.top, r.right, r.bottom].map(Math.round))} in ${JSON.stringify([box.left, box.top, box.right, box.bottom].map(Math.round))}`;
                }
              }
              if (performance.now() - t0 < watch) requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
          }, watchMs);
          await showcase(page).getByRole('button', { name: kind, exact: true }).click();
          await page.waitForTimeout(watchMs + 50);
          const { out, what } = await page.evaluate(() => ({ out: (window as unknown as { __out: number }).__out, what: (window as unknown as { __what: string }).__what }));
          expect(out, `${width}px ${hero} ${kind}: ${what} reaches ${out.toFixed(1)} px outside the stage`).toBeLessThanOrEqual(1);
        }
      }
      await expect(stage).toBeVisible();
      expect(await writes(page)).toEqual([]);
    });
  }

  test('FP-64 Vi: Slipstream lifts the figure while the ground shadow and the hero box stay put, at 0, 400, 640 and 1000 ms', async ({ page }) => {
    await open(page, 'specters', 'Specters');
    await showcase(page).locator('input[value="vi"]').check({ force: true });
    const cast = showcase(page).getByRole('button', { name: 'Cast', exact: true });
    await expect(cast).toBeEnabled({ timeout: 5000 });
    await expect(showcase(page).locator('.sa-showcase__stage .sa-hero--vi .sa-hero__img')).toBeVisible();
    await page.evaluate(() => {
      const hero = document.querySelector('.sa-showcase__stage .sa-hero--vi')!;
      const img = hero.querySelector('.sa-hero__img')!;
      const w = window as unknown as { __viSamples: unknown[]; __viT0: number; __viSample: () => unknown };
      w.__viSamples = [];
      w.__viSample = () => {
        const shadow = getComputedStyle(hero, '::after');
        const box = hero.getBoundingClientRect();
        const art = img.getBoundingClientRect();
        const running = hero.getAnimations({ subtree: true }).map((animation) => ({ name: (animation as CSSAnimation).animationName, pseudo: (animation.effect as KeyframeEffect).pseudoElement, onImg: (animation.effect as KeyframeEffect).target === img }));
        return {
          content: shadow.content,
          zIndex: shadow.zIndex,
          left: shadow.left,
          top: shadow.top,
          width: shadow.width,
          height: shadow.height,
          transform: shadow.transform,
          box: [box.left, box.top, box.width, box.height],
          imgTop: art.top,
          imgFilter: getComputedStyle(img).filter,
          running,
        };
      };
    });
    await cast.click();
    const t0 = Date.now();
    const samples: { at: number; s: Record<string, unknown> & { box: number[]; imgTop: number; running: { name: string; pseudo: string | null; onImg: boolean }[] } }[] = [];
    for (const at of [0, 400, 640, 1000]) {
      await page.waitForTimeout(Math.max(0, at - (Date.now() - t0)));
      samples.push({ at, s: await page.evaluate(() => (window as unknown as { __viSample: () => never }).__viSample()) });
    }
    const first = samples[0]!.s;
    expect(first.content).not.toBe('none');
    expect(first.zIndex).toBe('-1');
    expect(first.imgFilter).toBe('none');
    for (const { at, s } of samples) {
      const { imgTop, running, ...still } = s;
      const { imgTop: _a, running: _b, ...reference } = first;
      expect(still, `shadow and hero box at ${at} ms`).toEqual(reference);
      expect(running.filter((animation) => animation.pseudo !== null), `no animation on a pseudo-element at ${at} ms`).toEqual([]);
      expect(running.filter((animation) => animation.name === 'sa-arena-vi-cast' && !animation.onImg), `the cast moves only the img at ${at} ms`).toEqual([]);
      expect(imgTop).toBeLessThanOrEqual(first.imgTop + 4);
    }
    expect(Math.min(...samples.map(({ s }) => s.imgTop)), 'the figure rises during the cast').toBeLessThan(first.imgTop - 4);
    // Report the samples in the log as the shadow-stability evidence.
    console.log(`FP-64 shadow samples: ${JSON.stringify(samples.map(({ at, s }) => ({ at, left: s.left, top: s.top, width: s.width, height: s.height, transform: s.transform, box: s.box, imgTop: Math.round(s.imgTop * 10) / 10 })))}`);
    expect(await writes(page)).toEqual([]);
  });

  test('FP-64 Vi: the Quill Dart layer mirrors through --sa-fx-flip and never the sprite', async ({ page }) => {
    await open(page, 'specters', 'Specters');
    await showcase(page).locator('input[value="vi"]').check({ force: true });
    const attack = showcase(page).getByRole('button', { name: 'Attack', exact: true });
    await expect(attack).toBeEnabled({ timeout: 5000 });
    await attack.click();
    const layer = showcase(page).locator('.sa-showcase__stage .sa-hero--vi .sa-hero__fx');
    await expect(layer.locator('.sa-fx-vi-quill')).toHaveCount(1);
    const read = (flip: string | null) =>
      page.evaluate((value) => {
        const fx = document.querySelector<HTMLElement>('.sa-showcase__stage .sa-hero--vi .sa-hero__fx')!;
        if (value !== null) fx.style.setProperty('--sa-fx-flip', value);
        const img = document.querySelector('.sa-showcase__stage .sa-hero--vi .sa-hero__img')!;
        // The 2D matrix is [a b c d e f]; a is the x scale (with any rotation folded in), so a negative a on the layer is a mirror.
        const matrix = (element: Element) => new DOMMatrix(getComputedStyle(element).transform);
        return { flip: fx.style.getPropertyValue('--sa-fx-flip'), fx: matrix(fx).a, img: matrix(img).a, imgScale: getComputedStyle(img).scale };
      }, flip);
    const right = await read('1');
    expect(right.fx).toBeGreaterThan(2);
    const left = await read('-1');
    expect(left.fx).toBeLessThan(-2);
    expect(left.img).toBeGreaterThan(0);
    expect(right.img).toBeGreaterThan(0);
    expect(left.imgScale).not.toMatch(/^-/);
  });

  test('FP-64 Vi: with the page hidden, or reduced motion on, the figure is static with no layer and no running animation', async ({ page }) => {
    await open(page, 'specters', 'Specters');
    await showcase(page).locator('input[value="vi"]').check({ force: true });
    const hero = showcase(page).locator('.sa-showcase__stage .sa-hero--vi');
    await expect(hero).toHaveClass(/sa-is-animated/);
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(hero).toHaveClass(/sa-is-static/);
    await expect(hero.locator('.sa-hero__fx')).toHaveCount(0);
    await page.waitForTimeout(300);
    expect(await hero.evaluate((element) => element.getAnimations({ subtree: true }).length), 'hidden').toBe(0);
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(hero).toHaveClass(/sa-is-animated/);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(hero).toHaveClass(/sa-is-static/);
    await expect(hero.locator('.sa-hero__fx')).toHaveCount(0);
    await page.waitForTimeout(300);
    expect(await hero.evaluate((element) => element.getAnimations({ subtree: true }).length), 'reduced motion').toBe(0);
  });

  test('FP-24 Attack hits the practice target: hit at impact, then it strikes back and the hero flinches; nothing is written', async ({ page }) => {
    await open(page, 'specters', 'Specters');
    await page.evaluate(() => {
      const seen: Record<string, number> = {};
      const probes: Record<string, string> = { strike: '.sa-showcase__stage .sa-hero.sa-is-attack', hit: '.sa-showcase__stage .sa-minion.sa-is-hit', counter: '.sa-showcase__stage .sa-minion.sa-is-attack', flinch: '.sa-showcase__stage .sa-hero.sa-is-flinch' };
      const look = () => {
        for (const [name, selector] of Object.entries(probes)) if (seen[name] === undefined && document.querySelector(selector) !== null) seen[name] = performance.now();
      };
      new MutationObserver(look).observe(document.body, { subtree: true, attributes: true, childList: true, attributeFilter: ['class'] });
      (window as unknown as { __seen: Record<string, number> }).__seen = seen;
    });
    await showcase(page).getByRole('button', { name: 'Attack' }).click();
    await expect.poll(() => page.evaluate(() => Object.keys((window as unknown as { __seen: Record<string, number> }).__seen).length), { timeout: 3000 }).toBe(4);
    await expect(showcase(page).locator('[data-animation]')).toHaveAttribute('data-animation', 'idle');
    const seen = await page.evaluate(() => (window as unknown as { __seen: Record<string, number> }).__seen);
    expect(Object.keys(seen).sort()).toEqual(['counter', 'flinch', 'hit', 'strike']);
    expect(seen.strike!).toBeLessThan(seen.hit!);
    expect(seen.hit!).toBeLessThan(seen.counter!);
    expect(seen.counter!).toBeLessThan(seen.flinch!);
    expect(await writes(page)).toEqual([]);
    expect((await page.locator('.specter-arena-root').textContent()) ?? '').not.toMatch(/\bHP\b|damage|health|\d\s?%/i);
  });

  test('with reduced motion Attack, Cast and Ultimate are off with a note, and nothing animates', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, 'specters', 'Specters');
    await expect(showcase(page).getByRole('button', { name: 'Attack' })).toBeDisabled();
    await expect(showcase(page).getByRole('button', { name: 'Cast' })).toBeDisabled();
    await expect(showcase(page).getByRole('button', { name: 'Ultimate', exact: true })).toBeDisabled();
    await expect(showcase(page).getByText('Attack, Cast and Ultimate are off because reduced motion is requested.')).toBeVisible();
    await showcase(page).getByRole('radio', { name: /^Stitch/ }).check();
    await showcase(page).getByRole('button', { name: /^Bots with this Specter/ }).click();
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  });

  test('keeps the Assign button for bots with no Specter and drops it when none is left', async ({ page }) => {
    await page.goto('./?scenario=specters-unassigned');
    await dialog(page).getByRole('button', { name: 'Close' }).click();
    await sectionTab(page, 'Roster').click();
    await page.getByRole('button', { name: 'Browse Specter designs' }).click();
    await expect(showcase(page).getByRole('radio', { name: 'Vell held by 1' })).toBeChecked();
    await showcase(page).getByRole('button', { name: 'Assign Specters (4)' }).click();
    await dialog(page).getByRole('button', { name: 'Randomize all unassigned' }).click();
    await dialog(page).getByRole('button', { name: 'Done' }).click();
    await expect(showcase(page).getByRole('button', { name: /^Assign Specters/ })).toHaveCount(0);
    await expect(showcase(page).getByRole('radiogroup', { name: 'Heroes' }).getByRole('radio', { name: /not held yet/ })).toHaveCount(5);
  });

  test('at 390 px the showcase stacks, the page does not scroll sideways and the sprite fits', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, 'specters', 'Specters');
    await expect(showcase(page)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    const sprite = showcase(page).locator('img.sa-hero__img');
    await expect(sprite).toBeVisible();
    // FP-24: the stage is zoomed out to hold every effect, so the sprite is smaller than FP-23's 200 px at this width.
    const box = await sprite.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(40);
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(390);
  });

  test('the Specter stylesheet is scoped and leaves the host page alone', async ({ page }) => {
    await open(page, 'specters');
    await expect(rosterList(page)).toBeVisible();
    await expect(page.locator('style[data-specter-arena]')).toHaveCount(1);
    await expect(page.locator('style[data-specter-arena-specters]')).toHaveCount(1);
    const read = () => {
      const style = getComputedStyle(document.body);
      return { fontFamily: style.fontFamily, backgroundColor: style.backgroundColor };
    };
    const own = await page.evaluate(read);
    const control = await page.context().newPage();
    await control.goto('about:blank');
    const blank = await control.evaluate(read);
    expect(own).toEqual(blank);
  });

  test('is read-only to a browse: no write without a click', async ({ page }) => {
    await open(page, 'specters', 'Specters');
    await showcase(page).getByRole('radio', { name: /^Reeve/ }).check();
    await showcase(page).getByRole('button', { name: /^Bots with this Specter/ }).click();
    expect(await writes(page)).toEqual([]);
  });
});
