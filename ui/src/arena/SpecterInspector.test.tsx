import { rosterBody, setArenaScenario, useAppApi } from '@kirocrew/app-sdk';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ObservatoryPage } from '../observatory/ObservatoryPage';
import { ArenaView } from './ArenaView';
import { clearSceneArtCache } from './sceneAssetCache';
import { openSection } from './testData';
import type { ArenaProps } from './ArenaLive';

const collector = { state: 'running', reasonCode: null, sinceMs: 1 };
const bots = rosterBody('default').items;

beforeEach(() => clearSceneArtCache());
afterEach(() => {
  setArenaScenario(null);
  vi.restoreAllMocks();
});

const inspector = () => screen.getByRole('complementary', { name: 'Encounter inspector' });

async function selectAtlas(extra: Partial<ArenaProps> = {}) {
  setArenaScenario('arena');
  render(<ArenaView bots={bots} complete collector={collector} rosterRevision={1} specters={new Map()} xp={new Map()} {...extra} />);
  await screen.findByRole('group', { name: 'Arena map' });
  fireEvent.click(screen.getByRole('button', { name: 'List' }));
  fireEvent.click(within(screen.getByRole('table', { name: 'Specters' })).getByRole('button', { name: 'Atlas' }));
  await within(inspector()).findByRole('heading', { level: 2, name: 'Atlas' });
}

const requestsTo = (get: { mock: { calls: unknown[][] } }, route: RegExp): number => get.mock.calls.filter((call) => route.test(String(call[0]))).length;

describe('Specter inspector first screen', () => {
  it('shows the Bot, the Specter, the state, the current task, the abilities and View full profile, and nothing else', async () => {
    await selectAtlas({ onShowInRoster: vi.fn(), xpStatus: 'loading' });
    const panel = within(inspector());
    expect(panel.getByRole('heading', { level: 2, name: 'Atlas' })).toBeTruthy();
    expect(panel.getByText('Loading')).toBeTruthy();
    expect(panel.getByRole('region', { name: 'Current task' })).toBeTruthy();
    const abilities = panel.getByRole('list', { name: 'Abilities' });
    expect(within(abilities).getAllByRole('listitem').map((item) => item.getAttribute('data-ability'))).toEqual(['attack', 'cast', 'ultimate', 'exalted']);
    expect(panel.getByRole('button', { name: 'View full profile' })).toBeTruthy();
    const closed = [...inspector().querySelectorAll('details')].map((details) => details.querySelector('summary')?.textContent);
    expect(closed).toEqual(expect.arrayContaining(['About this Specter', 'Attempts', 'Coverage and activity', 'XP ledger', 'Source details', 'Diagnostics and Crew links']));
    for (const details of inspector().querySelectorAll('details')) expect((details as HTMLDetailsElement).open).toBe(false);
    expect(inspector().querySelector('.sa-arena-disclosure__body')).toBeNull();
    expect(panel.queryByRole('button', { name: 'Copy diagnostic summary' })).toBeNull();
  });

  it('calls onShowInRoster with the Bot when View full profile is pressed, and offers no button without the prop', async () => {
    const onShowInRoster = vi.fn();
    await selectAtlas({ onShowInRoster });
    fireEvent.click(within(inspector()).getByRole('button', { name: 'View full profile' }));
    expect(onShowInRoster).toHaveBeenCalledTimes(1);
    expect(onShowInRoster.mock.calls[0]?.[0]).toBe(bots.find((bot) => bot.displayName === 'Atlas')?.bindingId);
  });

  it('shows no View full profile button when the page gives no way to open the Roster', async () => {
    await selectAtlas();
    expect(within(inspector()).queryByRole('button', { name: 'View full profile' })).toBeNull();
  });

  it('says Unavailable when the XP ledger could not be read', async () => {
    await selectAtlas({ xpStatus: 'failed' });
    expect(within(inspector()).getByText('Unavailable')).toBeTruthy();
  });

  it('requests attempts and XP history for no Specter until their sections open, then once each', async () => {
    const get = vi.spyOn(useAppApi(), 'get');
    await selectAtlas();
    const before = { attempts: requestsTo(get, /\/attempts/), xp: requestsTo(get, /\/roster\/[^/]+\/xp/) };
    console.info(`[FP-37 PR 2] before any section opens: attempts getJson=${before.attempts}, xp-history getJson=${before.xp}`);
    expect(before).toEqual({ attempts: 0, xp: 0 });

    openSection(inspector(), 'XP ledger');
    await waitFor(() => expect(requestsTo(get, /\/roster\/[^/]+\/xp/)).toBe(1));
    expect(requestsTo(get, /\/attempts/)).toBe(0);

    openSection(inspector(), 'Attempts');
    await waitFor(() => expect(requestsTo(get, /\/attempts/)).toBe(1));
    openSection(inspector(), 'Coverage and activity');
    openSection(inspector(), 'Source details');
    await new Promise((resolve) => setTimeout(resolve, 50));
    const after = { attempts: requestsTo(get, /\/attempts/), xp: requestsTo(get, /\/roster\/[^/]+\/xp/) };
    console.info(`[FP-37 PR 2] after opening every section: attempts getJson=${after.attempts}, xp-history getJson=${after.xp}`);
    expect(after).toEqual({ attempts: 1, xp: 1 });
  });

  it('keeps an opened section mounted and does not fetch again when it is closed and reopened', async () => {
    const get = vi.spyOn(useAppApi(), 'get');
    await selectAtlas();
    const details = openSection(inspector(), 'XP ledger');
    await waitFor(() => expect(requestsTo(get, /\/roster\/[^/]+\/xp/)).toBe(1));
    details.open = false;
    fireEvent(details, new Event('toggle'));
    details.open = true;
    fireEvent(details, new Event('toggle'));
    expect(requestsTo(get, /\/roster\/[^/]+\/xp/)).toBe(1);
  });

  it('has no write control and makes no write', async () => {
    const post = vi.spyOn(useAppApi(), 'post');
    await selectAtlas({ onShowInRoster: vi.fn() });
    for (const summary of inspector().querySelectorAll('summary')) openSection(inspector(), summary.textContent ?? '');
    for (const name of [/accept/i, /reject/i, /reopen/i, /submit/i, /^block/i, /unlock/i, /cast now/i, /equip/i]) expect(screen.queryByRole('button', { name })).toBeNull();
    expect(post).not.toHaveBeenCalled();
  });

  it('uses no acceptance, percentage, HP or damage words, open or closed', async () => {
    await selectAtlas({ onShowInRoster: vi.fn() });
    const scan = (): string => inspector().textContent ?? '';
    expect(scan()).not.toMatch(/accepted|approved|\d\s?%|\bHP\b|damage|remaining/i);
    for (const summary of inspector().querySelectorAll('summary')) openSection(inspector(), summary.textContent ?? '');
    expect(scan()).not.toMatch(/accepted|approved|\d\s?%|\bHP\b|damage/i);
  });
});

describe('View full profile in the page', () => {
  it('opens the Roster with the same Bot selected', async () => {
    setArenaScenario('arena');
    render(<ObservatoryPage />);
    await screen.findByRole('group', { name: 'Arena map' });
    fireEvent.click(screen.getByRole('button', { name: 'List' }));
    fireEvent.click(within(screen.getByRole('table', { name: 'Specters' })).getByRole('button', { name: 'Atlas' }));
    await within(inspector()).findByRole('heading', { level: 2, name: 'Atlas' });
    fireEvent.click(within(inspector()).getByRole('button', { name: 'View full profile' }));
    expect(within(screen.getByRole('tablist', { name: 'Sections' })).getByRole('tab', { name: 'Roster' }).getAttribute('aria-selected')).toBe('true');
    expect(await screen.findByRole('heading', { name: 'Atlas' })).toBeTruthy();
  });
});
