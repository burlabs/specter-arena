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
const openList = () => fireEvent.click(screen.getByRole('button', { name: 'List' }));
const expandRail = () => fireEvent.click(screen.getByRole('button', { name: 'Show Specter rail' }));

describe('ready', () => {
  it('labels the arena FIXTURE in the toolbar, again in the list once it is open, and never LIVE', async () => {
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

  it('shows the as-of time in the toolbar and keeps the coverage sentence and collector words in the closed footer', async () => {
    setArenaScenario('arena');
    view();
    await settle();
    const coverage = screen.getByText(/^Coverage: \d+ bots? (has|have) a collection gap, \d+ bots? (is|are) unknown$/);
    expect(coverage.closest('details.sa-ops')?.hasAttribute('open')).toBe(false);
    expect(within(document.querySelector('details.sa-ops') as HTMLElement).getByText(/^Collector is running/)).toBeTruthy();
    expect(screen.getByText(/^As of/).closest('.sa-arena-toolbar')).not.toBeNull();
  });

  it('shows the stat cards from the roster and the ledger inside the closed footer, with a collapsed bots-on-the-field list', async () => {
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
    expect(stats.closest('details.sa-ops')?.hasAttribute('open')).toBe(false);
    expect(within(stats).getByText('Bots observed').nextElementSibling?.textContent).toBe(String(bots.length));
    expect(within(stats).getByText('Committed XP').nextElementSibling?.textContent).toBe('150');
    expect(document.querySelector('details.sa-bots-on-field')?.hasAttribute('open')).toBe(false);
    expandRail();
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
    expandRail();
    fireEvent.click(within(screen.getByRole('table', { name: 'Tasks' })).getAllByRole('button')[0]!);
    await waitFor(() => expect(live()).toMatch(/Selected /));
    const inspector = screen.getByRole('complementary', { name: 'Encounter inspector' });
    expect(await within(inspector).findByRole('heading', { level: 2 })).toBeTruthy();
    fireEvent.click(within(screen.getByRole('complementary', { name: 'Specters' })).getAllByRole('button')[1]!);
    expect(await within(inspector).findByRole('region', { name: 'Current task' })).toBeTruthy();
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

  it('starts with the rail as a tray and the inspector closed, at every width', async () => {
    setArenaScenario('arena');
    view();
    await settle();
    expect(layout().className).toContain('sa-is-rail-collapsed');
    expect(layout().className).toContain('sa-is-inspector-collapsed');
    expect(within(rail()).getByRole('button', { name: 'Show Specter rail' }).getAttribute('aria-expanded')).toBe('false');
    expect(inspectorPane().className).toContain('sa-is-collapsed');
    expect(document.getElementById('sa-arena-inspector-body')?.hidden).toBe(true);
    expect(within(rail()).getByRole('list', { name: 'Specter tray' })).toBeTruthy();
  });

  it('expands and collapses the rail on its own, points aria-controls at the body, and writes nothing to storage', async () => {
    setArenaScenario('arena');
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    view();
    await settle();
    const show = within(rail()).getByRole('button', { name: 'Show Specter rail' });
    expect(document.getElementById(show.getAttribute('aria-controls') ?? '')).not.toBeNull();
    fireEvent.click(show);
    expect(layout().className).not.toContain('sa-is-rail-collapsed');
    expect(document.getElementById('sa-arena-rail-body')?.hidden).toBe(false);
    expect(within(rail()).queryByRole('list', { name: 'Specter tray' })).toBeNull();
    fireEvent.click(within(rail()).getByRole('button', { name: 'Hide Specter rail' }));
    expect(layout().className).toContain('sa-is-rail-collapsed');
    expect(layout().className).toContain('sa-is-inspector-collapsed');
    expect(setItem).not.toHaveBeenCalled();
  });

  it('opens the inspector when something is selected, and closes it on Close', async () => {
    setArenaScenario('arena');
    view();
    await settle();
    expect(document.getElementById('sa-arena-inspector-body')?.hidden).toBe(true);
    openList();
    fireEvent.click(within(screen.getByRole('table', { name: 'Tasks' })).getAllByRole('button')[0]!);
    expect(document.getElementById('sa-arena-inspector-body')?.hidden).toBe(false);
    expect(layout().className).not.toContain('sa-is-inspector-collapsed');
    await within(inspectorPane()).findByRole('heading', { level: 2 });
    fireEvent.click(within(inspectorPane()).getByRole('button', { name: 'Close inspector' }));
    expect(document.getElementById('sa-arena-inspector-body')?.hidden).toBe(true);
    expect(layout().className).toContain('sa-is-inspector-collapsed');
  });

  it('lists a bot with no Specter in the rail and forwards onAssign and unassigned', async () => {
    setArenaScenario('arena');
    const onAssign = vi.fn();
    render(<ArenaView bots={bots} complete collector={collector} rosterRevision={1} specters={new Map()} xp={new Map()} onAssign={onAssign} unassigned={new Set([bots[0]!.bindingId])} />);
    await settle();
    expandRail();
    expect(within(rail()).getByRole('region', { name: `No Specter yet (${bots.length})` })).toBeTruthy();
    expect(within(rail()).getAllByRole('button', { name: /^Assign a Specter to / })).toHaveLength(1);
    fireEvent.click(within(rail()).getByRole('button', { name: /^Assign a Specter to / }));
    expect(onAssign).toHaveBeenCalledWith(bots[0]!.bindingId);
  });

  it('shows the status line instead of the group while Specters are loading', async () => {
    setArenaScenario('arena');
    render(<ArenaView bots={bots} complete collector={collector} rosterRevision={1} specters={new Map()} specterStatus="loading" xp={new Map()} />);
    await settle();
    expandRail();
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
    expect(container.querySelectorAll('.sa-xp-cue')).toHaveLength(0);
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
    const withSpecters = new Map(bots.slice(0, 2).map((bot, index) => [bot.bindingId, specterOf(bot, index === 0 ? 'Vesper' : 'Wisp')]));
    const first = render(<ArenaView bots={bots} complete collector={collector} rosterRevision={1} specters={withSpecters} xp={new Map()} />);
    for (let i = 0; i < 12; i += 1) await act(async () => void (await vi.advanceTimersByTimeAsync(0)));
    expect(first.container.querySelectorAll('.sa-xp-cue')).toHaveLength(0);
    done = true;
    await act(async () => void (await vi.advanceTimersByTimeAsync(15_000)));
    for (let i = 0; i < 12; i += 1) await act(async () => void (await vi.advanceTimersByTimeAsync(0)));
    expect(first.container.querySelectorAll('.sa-xp-cue')).toHaveLength(1);
    const cue = first.container.querySelector('.sa-xp-cue');
    expect(cue?.textContent).toBe('+17 XP');
    expect(cue?.closest('[data-cue-for]')?.getAttribute('data-cue-for')).toBe(bots[0]!.bindingId);
    expect(first.container.querySelector(`[data-cue-for="${bots[1]!.bindingId}"]`)).toBeNull();
    expect(first.container.querySelectorAll('.sa-minion.sa-is-defeat')).toHaveLength(1);

    first.unmount();
    const again = render(<ArenaView bots={bots} complete collector={collector} rosterRevision={1} specters={withSpecters} xp={new Map()} />);
    for (let i = 0; i < 12; i += 1) await act(async () => void (await vi.advanceTimersByTimeAsync(0)));
    expect(again.container.querySelectorAll('.sa-xp-cue')).toHaveLength(0);
    expect(document.querySelectorAll('.sa-token--enemy.sa-is-defeated').length).toBeGreaterThan(0);
  });

  describe('recipient cue and level-up accent', () => {
    const flush = async () => {
      for (let i = 0; i < 12; i += 1) await act(async () => void (await vi.advanceTimersByTimeAsync(0)));
    };
    const heroes = () => new Map(bots.slice(0, 2).map((bot, index) => [bot.bindingId, specterOf(bot, index === 0 ? 'Vesper' : 'Wisp')]));

    async function creditedBetweenPolls(owner = bots[0]!, xpCredited = 17) {
      setArenaScenario('arena');
      vi.useFakeTimers();
      const real = useAppApi().get.bind(useAppApi());
      const watched = creditedOf(77, owner, { xpCredited, runMs: 300_000, kind: 'worker' });
      const running = { ...watched, state: 'open', attemptState: 'working', closeReason: null, endedAtMs: null, closedAtMs: null, xpCredited: null } as const;
      let done = false;
      vi.spyOn(useAppApi(), 'get').mockImplementation((path: string) => {
        const state = new URL(path, 'http://x').searchParams.get('state');
        if (!path.includes('/tasks?')) return real(path);
        const body = state === 'open' ? (done ? [] : [running]) : state === 'credited' ? (done ? [watched] : []) : [];
        return Promise.resolve(new Response(JSON.stringify({ contractVersion: 1, items: body, nextCursor: null, asOfMs: 1794916800000 })));
      });
      const shown = render(<ArenaView bots={bots} complete collector={collector} rosterRevision={1} specters={heroes()} xp={new Map()} />);
      await flush();
      done = true;
      await act(async () => void (await vi.advanceTimersByTimeAsync(15_000)));
      await flush();
      return shown;
    }

    it('shows the cue above the task owner when the owner is the second bot, and nowhere else', async () => {
      const shown = await creditedBetweenPolls(bots[1]!, 9);
      expect([...shown.container.querySelectorAll('[data-cue-for]')].map((node) => [node.getAttribute('data-cue-for'), node.textContent])).toEqual([[bots[1]!.bindingId, '+9 XP']]);
    });

    it('draws no cue when the task owner has no Specter drawn', async () => {
      const shown = await creditedBetweenPolls(bots[3]!, 9);
      expect(shown.container.querySelectorAll('.sa-xp-cue')).toHaveLength(0);
    });

    it('shows a static cue with no defeat animation under reduced motion', async () => {
      vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce'), media: query, addEventListener: () => undefined, removeEventListener: () => undefined }));
      const shown = await creditedBetweenPolls();
      vi.unstubAllGlobals();
      const cue = shown.container.querySelector('.sa-xp-cue');
      expect(cue?.textContent).toBe('+17 XP');
      expect(cue?.classList.contains('sa-xp-cue--static')).toBe(true);
      expect(shown.container.querySelectorAll('.sa-is-defeat')).toHaveLength(0);
      expect(shown.container.querySelector('.sa-arena-scene.sa-is-static')).not.toBeNull();
    });

    it('draws no cue while the collector is paused', async () => {
      setArenaScenario('arena');
      const shown = render(<ArenaView bots={bots} complete collector={{ state: 'paused', reasonCode: null, sinceMs: 1 }} rosterRevision={1} specters={heroes()} xp={new Map()} />);
      await settle();
      expect(shown.container.querySelectorAll('.sa-xp-cue')).toHaveLength(0);
    });

    describe('short-turn credit', () => {
      const ledger = (bot: RosterItemV1, totalXp: number, creditedTaskCount: number) => new Map([[bot.bindingId, { ...xpOf(bot, totalXp, 1), creditedTaskCount }]]);
      const props = { bots, complete: true, collector, rosterRevision: 1 } as const;

      async function shortTurnBetweenPolls(owner = bots[0]!, steps = 1) {
        setArenaScenario('arena');
        vi.useFakeTimers();
        const shown = render(<ArenaView {...props} specters={heroes()} xp={ledger(owner, 100, 4)} xpStatus="ready" />);
        await flush();
        await act(async () => void (await vi.advanceTimersByTimeAsync(15_000)));
        shown.rerender(<ArenaView {...props} specters={heroes()} xp={ledger(owner, 100 + 3 * steps, 4 + steps)} xpStatus="ready" />);
        await flush();
        return shown;
      }
      const cuesOf = (root: HTMLElement) => [...root.querySelectorAll('[data-cue-for]')].map((node) => [node.getAttribute('data-cue-for'), node.textContent]);

      it('shows +3 XP above the Specter of the bot that earned the credit, once, and nowhere else', async () => {
        const shown = await shortTurnBetweenPolls(bots[1]!);
        expect(cuesOf(shown.container)).toEqual([[bots[1]!.bindingId, '+3 XP']]);
        expect(shown.container.querySelector('.sa-xp-cue')?.classList.contains('sa-xp-cue--static')).toBe(false);
        await act(async () => void (await vi.advanceTimersByTimeAsync(1_800)));
        expect(shown.container.querySelectorAll('.sa-xp-cue')).toHaveLength(0);
      });

      it('sums several short turns recorded in one poll to one cue above the same Specter', async () => {
        const shown = await shortTurnBetweenPolls(bots[0]!, 2);
        expect(cuesOf(shown.container)).toEqual([[bots[0]!.bindingId, '+6 XP']]);
      });

      it('draws no cue when the recipient has no Specter drawn', async () => {
        const shown = await shortTurnBetweenPolls(bots[3]!);
        expect(shown.container.querySelectorAll('.sa-xp-cue')).toHaveLength(0);
      });

      it('draws the cue static under reduced motion', async () => {
        vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce'), media: query, addEventListener: () => undefined, removeEventListener: () => undefined }));
        const shown = await shortTurnBetweenPolls();
        vi.unstubAllGlobals();
        const cue = shown.container.querySelector('.sa-xp-cue');
        expect(cue?.textContent).toBe('+3 XP');
        expect(cue?.classList.contains('sa-xp-cue--static')).toBe(true);
      });

      it('draws no cue on first load, however many short turns the ledger already holds', async () => {
        setArenaScenario('arena');
        vi.useFakeTimers();
        const shown = render(<ArenaView {...props} specters={heroes()} xp={ledger(bots[0]!, 300, 100)} xpStatus="ready" />);
        await flush();
        expect(shown.container.querySelectorAll('.sa-xp-cue')).toHaveLength(0);
      });

      it('draws no cue while the collector is paused', async () => {
        setArenaScenario('arena');
        vi.useFakeTimers();
        const paused = { state: 'paused', reasonCode: null, sinceMs: 1 };
        const shown = render(<ArenaView {...props} collector={paused} specters={heroes()} xp={ledger(bots[0]!, 100, 4)} xpStatus="ready" />);
        await flush();
        await act(async () => void (await vi.advanceTimersByTimeAsync(15_000)));
        shown.rerender(<ArenaView {...props} collector={paused} specters={heroes()} xp={ledger(bots[0]!, 103, 5)} xpStatus="ready" />);
        await flush();
        expect(shown.container.querySelectorAll('.sa-xp-cue')).toHaveLength(0);
      });
    });

    it('accents a Specter once when its level goes from 4 to 5, both readings ready, and clears it', async () => {
      setArenaScenario('arena');
      vi.useFakeTimers();
      const first = bots[0]!;
      const at = (level: number) => new Map([[first.bindingId, xpOf(first, level * 100, level)]]);
      const shown = render(<ArenaView bots={bots} complete collector={collector} rosterRevision={1} specters={heroes()} xp={at(4)} xpStatus="ready" />);
      await flush();
      expect(shown.container.querySelectorAll('.sa-is-levelup')).toHaveLength(0);
      shown.rerender(<ArenaView bots={bots} complete collector={collector} rosterRevision={1} specters={heroes()} xp={at(5)} xpStatus="ready" />);
      await flush();
      expect([...shown.container.querySelectorAll('.sa-token--specter.sa-is-levelup')].map((node) => node.getAttribute('data-token'))).toEqual([first.bindingId]);
      expect(shown.container.querySelector('.sa-level-tag')?.textContent).toBe('Level 5');
      await act(async () => void (await vi.advanceTimersByTimeAsync(1_200)));
      expect(shown.container.querySelectorAll('.sa-is-levelup')).toHaveLength(0);
      expect(shown.container.querySelector('.sa-level-tag')).toBeNull();
    });

    it('shows no accent for a level that was loading and then arrives', async () => {
      setArenaScenario('arena');
      vi.useFakeTimers();
      const first = bots[0]!;
      const shown = render(<ArenaView bots={bots} complete collector={collector} rosterRevision={1} specters={heroes()} xp={new Map()} xpStatus="loading" />);
      await flush();
      shown.rerender(<ArenaView bots={bots} complete collector={collector} rosterRevision={1} specters={heroes()} xp={new Map([[first.bindingId, xpOf(first, 500, 5)]])} xpStatus="ready" />);
      await flush();
      expect(shown.container.querySelectorAll('.sa-is-levelup')).toHaveLength(0);
    });

    it('reads a bot missing after a truncated XP walk as unavailable, so its later appearance at a higher level is no level-up', async () => {
      setArenaScenario('arena');
      vi.useFakeTimers();
      const first = bots[0]!;
      const shown = render(<ArenaView bots={bots} complete collector={collector} rosterRevision={1} specters={heroes()} xp={new Map()} xpStatus="ready" xpTruncated />);
      await flush();
      const token = shown.container.querySelector(`[data-token="${first.bindingId}"]`);
      expect(token?.getAttribute('aria-label')).not.toMatch(/Level/);
      shown.rerender(<ArenaView bots={bots} complete collector={collector} rosterRevision={1} specters={heroes()} xp={new Map([[first.bindingId, xpOf(first, 900, 9)]])} xpStatus="ready" xpTruncated />);
      await flush();
      expect(shown.container.querySelectorAll('.sa-is-levelup')).toHaveLength(0);
      expect(shown.container.querySelector(`[data-token="${first.bindingId}"]`)?.getAttribute('aria-label')).toMatch(/Level 9/);
    });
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

describe('the page-supplied host slots', () => {
  it('draws the mode bar in the modes host when the page gives one, and in place without one', async () => {
    setArenaScenario('arena');
    const host = document.createElement('div');
    document.body.append(host);
    const { container, unmount } = render(<ArenaView bots={bots} complete collector={collector} rosterRevision={1} specters={new Map()} xp={new Map()} modesHost={host} />);
    await settle();
    expect(host.querySelector('.sa-arena-modes')).not.toBeNull();
    expect(container.querySelector('.sa-arena-modes')).toBeNull();
    unmount();
    host.remove();
    view();
    await settle();
    expect(document.querySelector('.sa-arena-modes')).not.toBeNull();
  });

  it('draws the zoom and pause controls in the toolbar row, and leaves nothing above the map', async () => {
    setArenaScenario('arena');
    view();
    await settle();
    const toolbar = document.querySelector('.sa-arena-toolbar');
    expect(toolbar?.querySelector('.sa-arena-toolbar__hud .sa-arena-hud')).not.toBeNull();
    expect(document.querySelector('.sa-arena-scene > .sa-arena-hud')).toBeNull();
    expect(within(toolbar as HTMLElement).getByRole('toolbar', { name: 'Map controls' })).toBeTruthy();
  });
});
