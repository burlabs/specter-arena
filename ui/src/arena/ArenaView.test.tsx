import { setArenaScenario, useAppApi } from '@kirocrew/app-sdk';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RosterItemV1 } from '../contracts/types';
import { rosterBody } from '@kirocrew/app-sdk';
import { clearSceneArtCache } from './sceneAssetCache';
import { ArenaView } from './ArenaView';
import { MARKS } from './marks';
import { botOf, creditedOf, specterOf, xpOf } from './testData';

const collector = { state: 'running', reasonCode: null, sinceMs: 1 };
const bots: RosterItemV1[] = rosterBody('default').items;

beforeEach(() => clearSceneArtCache());
afterEach(() => {
  setArenaScenario(null);
  vi.restoreAllMocks();
  vi.useRealTimers();
});

function view(props: { bots?: RosterItemV1[]; complete?: boolean } = {}) {
  return render(<ArenaView bots={props.bots ?? bots} complete={props.complete ?? true} collector={collector} rosterRevision={1} specters={new Map()} xp={new Map()} />);
}

const settle = () => screen.findByRole('group', { name: 'Arena map' });
const listToggle = () => screen.getByRole('button', { name: 'List' });
/** The list is mounted only while its toggle is open. */
const openList = () => {
  if (listToggle().getAttribute('aria-expanded') === 'false') fireEvent.click(listToggle());
};
/** The rail starts folded to a tray. */
const openRail = () => fireEvent.click(screen.getByRole('button', { name: 'Show Specter rail' }));

describe('ready', () => {
  it('labels the arena FIXTURE in the toolbar, and again in the list once it is open, and never LIVE', async () => {
    setArenaScenario('arena');
    view();
    await settle();
    expect(screen.getAllByText('FIXTURE — demo data, not Crew activity')).toHaveLength(1);
    openList();
    expect(screen.getAllByText('FIXTURE — demo data, not Crew activity')).toHaveLength(2);
    expect(screen.queryByText('LIVE')).toBeNull();
    expect(document.body.textContent?.toLowerCase()).not.toContain('waiting on you');
    expect(document.body.textContent).not.toMatch(/\d\s?%/);
  });

  it('shows the as-of time in the toolbar, and the coverage line only inside Operational details', async () => {
    setArenaScenario('arena');
    view();
    await settle();
    const ops = document.querySelector('details.sa-ops') as HTMLDetailsElement;
    expect(ops.open).toBe(false);
    expect(within(ops).getByText(/^Coverage: \d+ bots? (has|have) a collection gap, \d+ bots? (is|are) unknown$/)).toBeTruthy();
    expect(within(ops).getByText(/^Collector is running\./)).toBeTruthy();
    expect(screen.getByText(/^As of/)).toBeTruthy();
    expect(ops.querySelector('summary')?.textContent).toBe('Operational details');
  });

  it('shows the stat cards from the roster and the ledger inside Operational details, and a collapsed bots-on-the-field list', async () => {
    setArenaScenario('arena');
    const first = bots[0];
    const second = bots[1];
    if (first === undefined || second === undefined) throw new Error('no bots');
    const xp = new Map([
      [first.bindingId, xpOf(first, 120, 2)],
      [second.bindingId, xpOf(second, 30, 1)],
    ]);
    render(<ArenaView bots={bots} complete collector={collector} rosterRevision={1} specters={new Map()} xp={xp} />);
    await settle();
    const stats = screen.getByRole('group', { name: 'Arena summary' });
    expect(within(stats).getByText('Bots observed').nextElementSibling?.textContent).toBe(String(bots.length));
    expect(within(stats).getByText('Committed XP').nextElementSibling?.textContent).toBe('150');
    expect(document.querySelector('details.sa-bots-on-field')?.hasAttribute('open')).toBe(false);
    expect(document.querySelector('details.sa-ops')?.contains(stats)).toBe(true);
    expect(within(screen.getByRole('complementary', { name: 'Specters' })).getByText('120 XP')).toBeTruthy();
  });

  it('says so when the roster is partial', async () => {
    setArenaScenario('arena');
    view({ complete: false });
    await settle();
    expect(screen.getByText(/roster is partial/)).toBeTruthy();
  });

  it('announces a selection from the scene, the rail and the list', async () => {
    setArenaScenario('arena');
    view();
    await settle();
    const live = () => screen.getAllByRole('status').map((node) => node.textContent).join('|');
    openList();
    fireEvent.click(within(screen.getByRole('table', { name: 'Tasks' })).getAllByRole('button')[0]!);
    await waitFor(() => expect(live()).toMatch(/Selected /));
    const inspector = screen.getByRole('complementary', { name: 'Encounter inspector' });
    expect(await within(inspector).findByRole('heading', { level: 2 })).toBeTruthy();
    openRail();
    fireEvent.click(within(screen.getByRole('complementary', { name: 'Specters' })).getAllByRole('button')[1]!);
    expect(await within(inspector).findByText(/Open tasks/)).toBeTruthy();
    expect(live()).toMatch(/open attempts?/);
  });

  it('makes no write for any interaction', async () => {
    setArenaScenario('arena');
    const post = vi.spyOn(useAppApi(), 'post');
    view();
    await settle();
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pause animation' }));
    for (const button of screen.getAllByRole('button').slice(0, 30)) fireEvent.click(button);
    fireEvent(window, new Event('resize'));
    fireEvent(window, new Event('focus'));
    expect(post).not.toHaveBeenCalled();
  });

  it('shows the no-longer-available fallback when the selected bot leaves the roster', async () => {
    setArenaScenario('arena');
    const { rerender } = view();
    await settle();
    openList();
    fireEvent.click(within(screen.getByRole('table', { name: 'Specters' })).getAllByRole('button')[0]!);
    rerender(<ArenaView bots={bots.slice(1)} complete collector={collector} rosterRevision={1} specters={new Map()} xp={new Map()} />);
    expect(screen.getByRole('heading', { name: 'This item is no longer available' })).toBeTruthy();
  });
});

describe('collapsible panes', () => {
  const rail = () => screen.getByRole('complementary', { name: 'Specters' });
  const inspectorPane = () => screen.getByRole('complementary', { name: 'Encounter inspector' });
  const layout = () => document.querySelector('.sa-arena-layout') as HTMLElement;
  const mediaMatches = (matches: boolean) =>
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: matches && query === '(max-width: 600px)', media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ['there is no matchMedia', null],
    ['the window is wide', false],
    ['the window is phone width', true],
  ])('starts with the rail folded, the inspector hidden and the list closed when %s', async (_name, phone) => {
    if (phone !== null) mediaMatches(phone);
    setArenaScenario('arena');
    view();
    await settle();
    expect(layout().className).toContain('sa-is-rail-collapsed');
    expect(layout().className).toContain('sa-is-inspector-collapsed');
    expect(within(rail()).getByRole('button', { name: 'Show Specter rail' }).getAttribute('aria-expanded')).toBe('false');
    expect(document.getElementById('sa-arena-inspector-body')?.hidden).toBe(true);
    expect(within(inspectorPane()).queryByRole('button', { name: /inspector/i })).toBeNull();
    expect(listToggle().getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('table', { name: 'Tasks' })).toBeNull();
    expect((document.querySelector('details.sa-ops') as HTMLDetailsElement).open).toBe(false);
  });

  it('expands and folds the rail on its own, points aria-controls at the body, and writes nothing to storage', async () => {
    setArenaScenario('arena');
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    view();
    await settle();
    const show = within(rail()).getByRole('button', { name: 'Show Specter rail' });
    expect(document.getElementById(show.getAttribute('aria-controls') ?? '')?.hidden).toBe(true);
    fireEvent.click(show);
    expect(layout().className).not.toContain('sa-is-rail-collapsed');
    expect(layout().className).toContain('sa-is-inspector-collapsed');
    expect(document.getElementById('sa-arena-rail-body')?.hidden).toBe(false);
    fireEvent.click(within(rail()).getByRole('button', { name: 'Hide Specter rail' }));
    expect(layout().className).toContain('sa-is-rail-collapsed');
    expect(setItem).not.toHaveBeenCalled();
  });

  it('opens the inspector when something is selected, and folds it when the selection clears', async () => {
    setArenaScenario('arena');
    view();
    await settle();
    expect(document.getElementById('sa-arena-inspector-body')?.hidden).toBe(true);
    openList();
    fireEvent.click(within(screen.getByRole('table', { name: 'Tasks' })).getAllByRole('button')[0]!);
    expect(document.getElementById('sa-arena-inspector-body')?.hidden).toBe(false);
    expect(layout().className).not.toContain('sa-is-inspector-collapsed');
    await within(inspectorPane()).findByRole('heading', { level: 2 });
    fireEvent.click(within(inspectorPane()).getAllByRole('button', { name: 'Close inspector' })[0]!);
    expect(layout().className).toContain('sa-is-inspector-collapsed');
  });

  it('lists a bot with no Specter in the rail and forwards onAssign and unassigned', async () => {
    setArenaScenario('arena');
    const onAssign = vi.fn();
    render(<ArenaView bots={bots} complete collector={collector} rosterRevision={1} specters={new Map()} xp={new Map()} onAssign={onAssign} unassigned={new Set([bots[0]!.bindingId])} />);
    await settle();
    openRail();
    expect(within(rail()).getByRole('region', { name: `No Specter yet (${bots.length})` })).toBeTruthy();
    expect(within(rail()).getAllByRole('button', { name: /^Assign a Specter to / })).toHaveLength(1);
    fireEvent.click(within(rail()).getByRole('button', { name: /^Assign a Specter to / }));
    expect(onAssign).toHaveBeenCalledWith(bots[0]!.bindingId);
  });

  it('shows the status line instead of the group while Specters are loading', async () => {
    setArenaScenario('arena');
    render(<ArenaView bots={bots} complete collector={collector} rosterRevision={1} specters={new Map()} specterStatus="loading" xp={new Map()} />);
    await settle();
    expect(within(rail()).getByText('Specters are loading.')).toBeTruthy();
    expect(within(rail()).queryByText(/No Specter yet/)).toBeNull();
  });
});

describe('states', () => {
  it('is loading first', () => {
    setArenaScenario('arena');
    view();
    expect(screen.getByText('Loading the arena…')).toBeTruthy();
  });

  it('says there are no bots on an empty complete roster, and still reads tasks', async () => {
    setArenaScenario('arena-empty');
    view({ bots: [] });
    expect(await screen.findByText('No bots are on the roster yet')).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Arena map' })).toBeNull();
  });

  it('draws an empty field when the roster has bots and no tasks', async () => {
    setArenaScenario('arena-empty');
    view({ bots: [botOf(1)] });
    await settle();
    openList();
    expect(screen.getByRole('table', { name: 'Tasks' })).toBeTruthy();
  });

  it.each([
    ['not supported', new Response('{}', { status: 404 }), 'Tasks are not available on this backend', false],
    ['not permitted', new Response('{}', { status: 403 }), 'Not permitted', true],
    ['offline', null, 'Could not reach the app backend', true],
    ['an error', new Response('{}', { status: 500 }), 'Tasks could not be loaded', true],
    ['an unknown body', new Response('{"a":1}'), 'Tasks answered in a form this page does not know', true],
  ])('shows %s', async (_name, response, title, retry) => {
    setArenaScenario('arena');
    vi.spyOn(useAppApi(), 'get').mockImplementation(() => (response === null ? Promise.reject(new TypeError('x')) : Promise.resolve(response.clone())));
    view();
    expect(await screen.findByText(title)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Retry' }) !== null).toBe(retry);
  });

  it('keeps the last snapshot with a stale banner when a later poll fails, and retries', async () => {
    setArenaScenario('arena');
    vi.useFakeTimers();
    const real = useAppApi().get.bind(useAppApi());
    let down = false;
    vi.spyOn(useAppApi(), 'get').mockImplementation((path: string) => (down && path.includes('/tasks') ? Promise.resolve(new Response('{}', { status: 500 })) : real(path)));
    view();
    for (let i = 0; i < 12; i += 1) await act(async () => void (await vi.advanceTimersByTimeAsync(0)));
    expect(screen.getByRole('group', { name: 'Arena map' })).toBeTruthy();
    down = true;
    await act(async () => void (await vi.advanceTimersByTimeAsync(15_000)));
    for (let i = 0; i < 12; i += 1) await act(async () => void (await vi.advanceTimersByTimeAsync(0)));
    const banner = screen.getByRole('alert');
    expect(banner.textContent).toMatch(/Showing data from .*Tasks could not be loaded/);
    expect(screen.getByRole('group', { name: 'Arena map' })).toBeTruthy();
    down = false;
    fireEvent.click(within(banner).getByRole('button', { name: 'Retry' }));
    for (let i = 0; i < 12; i += 1) await act(async () => void (await vi.advanceTimersByTimeAsync(0)));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('polls only while mounted', async () => {
    setArenaScenario('arena');
    vi.useFakeTimers();
    const get = vi.spyOn(useAppApi(), 'get');
    const { unmount } = view();
    for (let i = 0; i < 12; i += 1) await act(async () => void (await vi.advanceTimersByTimeAsync(0)));
    unmount();
    const calls = get.mock.calls.length;
    await act(async () => void (await vi.advanceTimersByTimeAsync(60_000)));
    expect(get.mock.calls.length).toBe(calls);
  });
});

describe('performance marks', () => {
  it('marks data-ready and first-render once, and an update pair on a later poll', async () => {
    setArenaScenario('arena');
    vi.useFakeTimers();
    const mark = vi.spyOn(performance, 'mark');
    view();
    for (let i = 0; i < 12; i += 1) await act(async () => void (await vi.advanceTimersByTimeAsync(0)));
    expect(mark.mock.calls.map(([name]) => name)).toEqual([MARKS.dataReady, MARKS.firstRender]);
    await act(async () => void (await vi.advanceTimersByTimeAsync(15_000)));
    for (let i = 0; i < 12; i += 1) await act(async () => void (await vi.advanceTimersByTimeAsync(0)));
    expect(mark.mock.calls.map(([name]) => name)).toEqual([MARKS.dataReady, MARKS.firstRender, MARKS.updateStart, MARKS.updateEnd]);
  });
});

describe('with Specters', () => {
  it('names a Specter by its bot', async () => {
    setArenaScenario('arena');
    render(<ArenaView bots={bots} complete collector={collector} rosterRevision={1} specters={new Map([[bots[0]!.bindingId, specterOf(bots[0]!, 'Vesper')]])} xp={new Map()} />);
    await settle();
    const token = document.querySelector('[data-scene-node="specter"]');
    expect(token?.getAttribute('aria-label')).toMatch(/^Atlas/);
    expect(token?.getAttribute('aria-label')).not.toMatch(/Vesper/);
    expect(token?.querySelector('.sa-token__label')?.textContent).toBe('Atlas');
  });
});

describe('celebrations', () => {
  it('plays nothing on first load, even though credited tasks are already on the field', async () => {
    setArenaScenario('arena');
    const { container } = view();
    await settle();
    expect(container.querySelectorAll('[data-cue]')).toHaveLength(0);
    expect(container.querySelectorAll('.sa-is-defeat')).toHaveLength(0);
    expect(document.querySelectorAll('.sa-token--enemy.sa-is-defeated').length).toBeGreaterThan(0);
  });

  it('plays exactly one cue with the XP the task wrote when a task the user was watching is credited between two polls, and none after a remount', async () => {
    setArenaScenario('arena');
    vi.useFakeTimers();
    const real = useAppApi().get.bind(useAppApi());
    const watched = creditedOf(77, bots[0]!, { xpCredited: 17, runMs: 300_000, kind: 'worker' });
    const running = { ...watched, state: 'open', attemptState: 'working', closeReason: null, endedAtMs: null, closedAtMs: null, xpCredited: null } as const;
    let done = false;
    vi.spyOn(useAppApi(), 'get').mockImplementation((path: string) => {
      const state = new URL(path, 'http://x').searchParams.get('state');
      if (!path.includes('/tasks?')) return real(path);
      const body = state === 'open' ? (done ? [] : [running]) : state === 'credited' ? (done ? [watched] : []) : [];
      return Promise.resolve(new Response(JSON.stringify({ contractVersion: 1, items: body, nextCursor: null, asOfMs: 1794916800000 })));
    });
    const first = view();
    for (let i = 0; i < 12; i += 1) await act(async () => void (await vi.advanceTimersByTimeAsync(0)));
    expect(first.container.querySelectorAll('[data-cue]')).toHaveLength(0);
    done = true;
    await act(async () => void (await vi.advanceTimersByTimeAsync(15_000)));
    for (let i = 0; i < 12; i += 1) await act(async () => void (await vi.advanceTimersByTimeAsync(0)));
    expect(first.container.querySelectorAll('[data-cue]')).toHaveLength(1);
    const cue = first.container.querySelector('[data-cue]');
    expect(cue?.textContent).toMatch(/Task credited/);
    expect(cue?.textContent).not.toMatch(/Outcome accepted/);
    expect(cue?.textContent).toMatch(/Worker task · 5 min · \+17 XP/);
    expect(first.container.querySelectorAll('.sa-minion.sa-is-defeat')).toHaveLength(1);

    first.unmount();
    const again = view();
    for (let i = 0; i < 12; i += 1) await act(async () => void (await vi.advanceTimersByTimeAsync(0)));
    expect(again.container.querySelectorAll('[data-cue]')).toHaveLength(0);
    expect(document.querySelectorAll('.sa-token--enemy.sa-is-defeated').length).toBeGreaterThan(0);
  });

  it('says plainly that a minion size is not progress and that a task closes by itself', async () => {
    setArenaScenario('arena');
    view();
    await settle();
    expect(screen.getByText(/size follows how long its task has run\. It never means progress or remaining effort\./)).toBeTruthy();
    expect(screen.queryByText(/accept/i)).toBeNull();
  });
});

describe('FP-21 fold-ins', () => {
  it('shows the attack legend and Loading or Unavailable XP until the ledger has been read, then the real numbers', async () => {
    setArenaScenario('arena');
    const first = bots[0]!;
    const { rerender } = render(<ArenaView bots={bots} complete collector={collector} rosterRevision={1} specters={new Map()} xp={new Map()} xpStatus="loading" />);
    await settle();
    expect(screen.getByText(/^Attacks show live activity, not progress\./)).toBeTruthy();
    const stats = screen.getByRole('group', { name: 'Arena summary' });
    expect(within(stats).getByText('Committed XP').nextElementSibling?.textContent).toBe('Loading');
    expect(document.body.textContent).not.toMatch(/Lv\. 1 · 0 XP/);
    expect(document.body.textContent).not.toContain('Level 1, ');
    rerender(<ArenaView bots={bots} complete collector={collector} rosterRevision={1} specters={new Map()} xp={new Map()} xpStatus="failed" />);
    expect(within(screen.getByRole('group', { name: 'Arena summary' })).getByText('Committed XP').nextElementSibling?.textContent).toBe('Unavailable');
    rerender(<ArenaView bots={bots} complete collector={collector} rosterRevision={1} specters={new Map()} xp={new Map([[first.bindingId, xpOf(first, 120, 2)]])} xpStatus="ready" />);
    expect(within(screen.getByRole('group', { name: 'Arena summary' })).getByText('Committed XP').nextElementSibling?.textContent).toBe('120');
  });

  it('shows the paused plate and starts no exchange timer while the collector is paused', async () => {
    setArenaScenario('arena');
    render(<ArenaView bots={bots} complete collector={{ state: 'paused', reasonCode: null, sinceMs: 1 }} rosterRevision={1} specters={new Map()} xp={new Map()} />);
    await settle();
    const plates = document.querySelectorAll('.sa-arena-plate--paused');
    expect(plates).toHaveLength(1);
    expect(document.querySelector('.sa-hero__fx')).toBeNull();
  });
});
