import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { setArenaScenario, setFixtureScenario, setTaskScenario, setTrackingScenario } from '@kirocrew/app-sdk';
import { afterEach, describe, expect, it } from 'vitest';
import { trackingChangePath } from '../host';
import { ObservatoryPage } from '../observatory/ObservatoryPage';
import { WATCHED_KEY, writeWatched } from '../observatory/watched';
import { CUT, FAILED, KEPT } from './copy';
import { TrackingPanel } from './TrackingPanel';
import { parseTracking } from './useTracking';

const ATLAS = 'bnd_aaaaaaaaaaaaaaaaaaaa0001';
const good = { contractVersion: 1, asOfMs: 5, truncated: false, items: [{ bindingId: ATLAS, displayName: null, tracked: false, sinceMs: 1, goneFromCrew: true }] };

afterEach(() => {
  setArenaScenario(null);
});

const tab = (name: string) => fireEvent.click(within(screen.getByRole('tablist', { name: 'Sections' })).getByRole('tab', { name }));
async function open() {
  render(<ObservatoryPage />);
  await waitFor(() => expect(screen.queryByText('Loading bots…')).toBeNull());
  tab('Roster');
}
const panel = () => screen.queryByRole('region', { name: 'Untracked and gone' });
const row = (name: string) => within(panel() as HTMLElement).getByRole('group', { name });
const names = () => [...document.querySelectorAll('.sa-roster [data-binding-id] strong')].map((node) => node.textContent);
const select = (name: string) => fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${name}`) }));
const watchedNow = () => JSON.parse(window.localStorage.getItem(WATCHED_KEY) ?? '{}') as { ids: string[] };

describe('parseTracking', () => {
  it('takes the contract body and refuses anything else', () => {
    expect(parseTracking(good)).toBe(good);
    expect(parseTracking({ ...good, truncated: true, items: Array.from({ length: 500 }, () => good.items[0]) }).items).toHaveLength(500);
    const [item] = good.items;
    for (const body of [null, [], { ...good, contractVersion: 2 }, { ...good, asOfMs: -1 }, { ...good, items: {} }, { ...good, items: [{ ...item, tracked: 'no' }] }, { ...good, items: [{ ...item, displayName: 5 }] }, { ...good, truncated: undefined }, { ...good, extra: 1 }, { ...good, items: [{ ...item, bindingId: 'bnd x/..' }] }, { ...good, items: [{ ...item, extra: 1 }] }, { ...good, items: [{ ...item, tracked: true, goneFromCrew: false }] }, { ...good, items: Array.from({ length: 501 }, () => item) }]) {
      expect(() => parseTracking(body)).toThrow();
    }
  });

  it('encodes an id it puts in a path', () => {
    expect(trackingChangePath('a/../b?c', false)).toBe('/apps/specter-arena/api/roster/a%2F..%2Fb%3Fc/untrack');
    expect(trackingChangePath('a b', true)).toBe('/apps/specter-arena/api/roster/a%20b/track');
  });
});

describe('the Untracked and gone panel', () => {
  it('is absent while no bot is untracked or gone', async () => {
    await open();
    await screen.findByText('7 of 7 bots');
    expect(panel()).toBeNull();
  });

  it('FP-70-AC14, AC15, AC16: marks each bot with an emblem and text, says history is kept, and shows a name as text only', async () => {
    setTrackingScenario('mixed');
    await open();
    await waitFor(() => expect(panel()).not.toBeNull());
    expect(row('Gale').textContent).toContain('Gone from Crew');
    expect(row('Gale').textContent).toContain('Gone from Crew since ');
    expect(row('Gale').querySelector('[data-emblem="gone"]')?.getAttribute('aria-hidden')).toBe('true');
    expect(row('Harrow').textContent).toContain('Untracked since ');
    expect(row('Harrow').querySelector('[data-emblem="untracked"]')).not.toBeNull();
    expect(row('<b>Isolde</b>').querySelectorAll('[data-emblem]')).toHaveLength(2);
    expect(within(row('Gale')).getByRole('button', { name: 'Untrack' })).toBeTruthy();
    expect(within(row('Harrow')).getByRole('button', { name: 'Track again' })).toBeTruthy();
    expect(panel()?.textContent).toContain('Purge old history on the Data page.');
  });

  it('FP-70-AC11: untracks a gone bot in one click and never by itself', async () => {
    setTrackingScenario('mixed');
    await open();
    await waitFor(() => expect(panel()).not.toBeNull());
    expect(row('Gale').textContent).not.toContain('Untracked');
    fireEvent.click(within(row('Gale')).getByRole('button', { name: 'Untrack' }));
    await waitFor(() => expect(row('Gale').textContent).toContain('Untracked'));
    expect(row('Gale').textContent).toContain('Gone from Crew');
  });
});

describe('FP-70-AC01, FP-70-AC05: untrack and track again', () => {
  it('hides the bot at once, keeps it in Watched, and brings it back with focus on its row', async () => {
    writeWatched([ATLAS]);
    await open();
    await waitFor(() => expect(names()).toEqual(['Atlas']));
    select('Atlas');
    expect(screen.getByText(KEPT)).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Untrack' }));
    await waitFor(() => expect(panel()).not.toBeNull());
    await screen.findByText('0 of 6 bots');
    expect(document.activeElement).toBe(screen.getByRole('searchbox', { name: 'Search bots by name' }));
    expect(screen.getByText('This bot is no longer on the roster.')).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Refresh' })));
    expect(watchedNow().ids).toEqual([ATLAS]);
    fireEvent.click(within(row('Atlas')).getByRole('button', { name: 'Track again' }));
    await waitFor(() => expect(names()).toContain('Atlas'));
    expect(panel()).toBeNull();
    await waitFor(() => expect((document.activeElement as HTMLElement).dataset.bindingId).toBe(ATLAS));
  });

  it('says so when a change fails, and hides nothing', async () => {
    setTrackingScenario('refusing');
    await open();
    select('Atlas');
    fireEvent.click(await screen.findByRole('button', { name: 'Untrack' }));
    expect((await screen.findByRole('alert')).textContent).toBe(FAILED);
    expect(names()).toContain('Atlas');
  });

  it('does not ask for a new bot while every bot is untracked', async () => {
    setFixtureScenario('empty');
    setTrackingScenario('mixed');
    await open();
    await waitFor(() => expect(panel()).not.toBeNull());
    expect(screen.queryByText('No bots are on the roster yet')).toBeNull();
  });
});

describe('a backend without the routes, or one that fails', () => {
  it('shows no control on a backend without tracking, and Watched is pruned as before', async () => {
    setTrackingScenario('unsupported');
    writeWatched([ATLAS, 'bnd_gone']);
    await open();
    await waitFor(() => expect(watchedNow().ids).toEqual([ATLAS]));
    select('Atlas');
    expect(screen.queryByRole('button', { name: 'Untrack' })).toBeNull();
  });

  it('prunes nothing from Watched while the list cannot be read', async () => {
    setTrackingScenario('failing');
    writeWatched([ATLAS, 'bnd_hidden']);
    await open();
    await waitFor(() => expect(names()).toEqual(['Atlas']));
    expect(watchedNow().ids).toEqual([ATLAS, 'bnd_hidden']);
    expect(panel()).toBeNull();
  });
});

describe('the Arena total', () => {
  it('counts only the XP of the bots it shows', async () => {
    setArenaScenario('arena');
    setTaskScenario('tasks');
    render(<ObservatoryPage />);
    const total = async () => Number((await screen.findByText('Committed XP')).nextElementSibling?.textContent);
    await waitFor(async () => expect(await total()).toBeGreaterThan(115));
    const before = await total();
    tab('Roster');
    select('Atlas');
    fireEvent.click(await screen.findByRole('button', { name: 'Untrack' }));
    await waitFor(() => expect(panel()).not.toBeNull());
    tab('Arena');
    await waitFor(async () => expect(await total()).toBe(before - 115));
  });
});

describe('a list that was cut', () => {
  const props = { items: good.items, failed: false, change: () => undefined };
  it('says so only when the backend did', () => {
    const { rerender } = render(<TrackingPanel {...props} truncated={false} />);
    expect(screen.queryByText(CUT)).toBeNull();
    rerender(<TrackingPanel {...props} truncated />);
    expect(screen.getByText(CUT)).toBeTruthy();
  });
});
