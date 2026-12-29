import { rosterBody, setArenaScenario, setScheduleScenario, setTaskScenario, setWaitScenario, useAppApi } from '@kirocrew/app-sdk';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RosterItemV1 } from '../contracts/types';
import { LAST_VISIT_KEY } from '../observatory/lastVisit';
import { AwayCard } from './AwayCard';
import { ArenaView } from './ArenaView';
import { stubPhone } from './testPhone';
import { clearSceneArtCache } from './sceneAssetCache';
import { specterOf } from './testData';
import { recapPath, waitsPath } from '../host';

const collector = { state: 'running', reasonCode: null, sinceMs: 1 };
const bots: RosterItemV1[] = rosterBody('default').items;
const NOW = new Date(2026, 10, 24, 15, 0, 0);
const MIN = 60_000;
const DAY = 24 * 60 * MIN;

const flush = async () => {
  for (let i = 0; i < 12; i += 1) await act(async () => void (await vi.advanceTimersByTimeAsync(0)));
};
const seed = (agoMs: number | 'raw', raw?: string) => window.localStorage.setItem(LAST_VISIT_KEY, agoMs === 'raw' ? (raw ?? '') : JSON.stringify({ v: 1, atMs: NOW.getTime() - agoMs }));
const mount = (specters: ReadonlyMap<string, ReturnType<typeof specterOf>> = new Map()) => render(<ArenaView bots={bots} complete collector={collector} rosterRevision={1} specters={specters} xp={new Map()} />);
const card = () => screen.queryByRole('region', { name: 'While you were away' });
const recapCalls = (get: { mock: { calls: unknown[][] } }) => get.mock.calls.map(([path]) => String(path)).filter((path) => path.includes('/recap?'));
const periodOf = (path: string) => {
  const params = new URL(path, 'http://x').searchParams;
  return { fromMs: Number(params.get('fromMs')), toMs: Number(params.get('toMs')) };
};

beforeEach(() => {
  clearSceneArtCache();
  window.localStorage.clear();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame'] });
  vi.setSystemTime(NOW);
  setArenaScenario('arena');
});
afterEach(() => {
  cleanup();
  setArenaScenario(null);
  setTaskScenario(null);
  setWaitScenario(null);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('when the card appears (FP-66-AC01, AC02, AC03)', () => {
  it('AC01 shows the card on opening Live after 40 minutes, with the period it asked for', async () => {
    seed(40 * MIN);
    const get = vi.spyOn(useAppApi(), 'get');
    mount();
    await flush();
    expect(card()).not.toBeNull();
    expect(recapCalls(get).map(periodOf)).toEqual([{ fromMs: NOW.getTime() - 40 * MIN, toMs: NOW.getTime() }]);
  });

  it.each([
    ['a first visit', null],
    ['29 minutes ago', 29 * MIN],
    ['a stored time in the future', -5 * MIN],
  ])('AC02 shows no card and reads no recap after %s', async (_name, ago) => {
    if (ago !== null) seed(ago);
    const get = vi.spyOn(useAppApi(), 'get');
    mount();
    await flush();
    expect(card()).toBeNull();
    expect(recapCalls(get)).toEqual([]);
  });

  it.each([
    ['not JSON', '{nope'],
    ['a wrong version', JSON.stringify({ v: 2, atMs: NOW.getTime() - 3_600_000 })],
    ['a text time', JSON.stringify({ v: 1, atMs: 'yesterday' })],
  ])('AC02 shows no card when the stored time is %s', async (_name, raw) => {
    seed('raw', raw);
    mount();
    await flush();
    expect(card()).toBeNull();
  });

  it('AC03 shows an absence over 7 days as the last 7 days, and says so', async () => {
    seed(10 * DAY);
    const get = vi.spyOn(useAppApi(), 'get');
    mount();
    await flush();
    expect(recapCalls(get).map(periodOf)).toEqual([{ fromMs: NOW.getTime() - 7 * DAY, toMs: NOW.getTime() }]);
    expect(within(card()!).getByText('You were away longer than 7 days. This shows the last 7 days.')).toBeTruthy();
    expect(within(card()!).getByText(/^7 d|^168 h/)).toBeTruthy();
  });

  it('shows no note for an ordinary absence', async () => {
    seed(3 * 60 * MIN);
    mount();
    await flush();
    expect(within(card()!).queryByText(/longer than 7 days/)).toBeNull();
  });
});

describe('the clock (FP-66-AC04, AC05)', () => {
  it('AC04 writes nothing on open and saves the time a minute later', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    mount();
    await flush();
    expect(setItem).not.toHaveBeenCalled();
    await act(async () => void (await vi.advanceTimersByTimeAsync(60_000)));
    expect(JSON.parse(window.localStorage.getItem(LAST_VISIT_KEY) ?? 'null')).toEqual({ v: 1, atMs: NOW.getTime() + 60_000 });
  });

  it('AC05 a second tab opened while the first is watching sees no card', async () => {
    seed(40 * MIN);
    const first = mount();
    await flush();
    expect(card()).not.toBeNull();
    await act(async () => void (await vi.advanceTimersByTimeAsync(60_000)));
    first.unmount();
    mount();
    await flush();
    expect(card()).toBeNull();
  });
});

describe('the counts (FP-66-AC06 to AC10, AC16)', () => {
  beforeEach(() => seed(40 * MIN));

  it('AC06 counts the five runs that ended and the one still going, with how they ended', async () => {
    mount();
    await flush();
    const counts = within(card()!).getByRole('list', { name: 'Counts since your last visit' });
    const ended = within(counts).getByText('Runs ended').closest('li')!;
    expect(within(ended).getByText('5')).toBeTruthy();
    expect(within(ended).getByText('4 cleanly, 1 otherwise')).toBeTruthy();
    expect(within(within(counts).getByText('Still going').closest('li')!).getByText('1')).toBeTruthy();
  });

  it('AC07 never says succeeded, won, lost, victory or defeat', async () => {
    mount();
    await flush();
    expect(card()!.textContent).not.toMatch(/succe|\bwon\b|\blost\b|victor|defeat|waiting on you|\d\s?%/i);
    expect(card()!.textContent).toMatch(/Cleanly/);
    expect(card()!.textContent).toMatch(/Otherwise/);
  });

  it('AC08 a truncated recap shows no totals and says the period was too busy', async () => {
    const real = useAppApi().get.bind(useAppApi());
    vi.spyOn(useAppApi(), 'get').mockImplementation(async (path: string) => {
      const response = (await real(path)) as Response;
      if (!path.includes('/recap?')) return response;
      const body = (await response.json()) as { tasks: unknown[] };
      return new Response(JSON.stringify({ ...body, tasks: body.tasks.slice(0, 2), truncated: true, omittedCount: 4 }));
    });
    mount();
    await flush();
    expect(within(card()!).getByText(/too busy to count in full/)).toBeTruthy();
    expect(within(card()!).queryByText('Runs ended')).toBeNull();
    expect(within(card()!).getByRole('button', { name: 'Play it back' })).toBeTruthy();
  });

  it('AC09 states the time that was not collected in minutes, with a marker', async () => {
    mount();
    await flush();
    expect(within(card()!).getByText(/^\d+ minutes? (was|were) not collected$/)).toBeTruthy();
    expect(card()!.querySelector('.sa-away__unknown[data-emblem="unknown"]')).not.toBeNull();
  });

  it('AC10 lists at most three Bots, most runs ended first', async () => {
    mount(new Map(bots.map((bot) => [bot.bindingId, specterOf(bot, 'Vesper')])));
    await flush();
    const rows = within(card()!).getAllByRole('row').slice(1);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.length).toBeLessThanOrEqual(3);
    const ended = rows.map((row) => Number(within(row).getAllByRole('cell')[1]?.textContent));
    expect(ended).toEqual([...ended].sort((a, b) => b - a));
  });

  it('AC16 gives each count an emblem and a text label, with a different outline for each', async () => {
    setWaitScenario('unsupported');
    mount();
    await flush();
    const items = within(card()!).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    for (const item of items) {
      expect(item.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
      expect(item.textContent).toMatch(/Runs ended|Still going/);
    }
    const shapes = items.map((item) => item.querySelector('.sa-away__shape')?.getAttribute('d'));
    expect(new Set(shapes).size).toBe(2);
  });
});

describe('actions (FP-66-AC11, AC12, AC15)', () => {
  beforeEach(() => seed(40 * MIN));

  it('AC11 Play it back opens the player on exactly the card period', async () => {
    const get = vi.spyOn(useAppApi(), 'get');
    mount();
    await flush();
    const cardPeriod = periodOf(recapCalls(get)[0]!);
    fireEvent.click(within(card()!).getByRole('button', { name: 'Play it back' }));
    await flush();
    expect(card()).toBeNull();
    expect(screen.getByRole('heading', { name: 'Arena: While you were away' })).toBeTruthy();
    expect(screen.getByRole('slider', { name: 'Playback position' })).toBeTruthy();
    expect(recapCalls(get).map(periodOf)).toEqual([cardPeriod, cardPeriod]);
    expect(within(screen.getByRole('group', { name: 'Arena view' })).getAllByRole('button').map((button) => button.textContent)).toEqual(['Live', 'Today', 'Yesterday', 'This week']);
  });

  it('keeps the card after Play it back and Exit to live', async () => {
    mount();
    await flush();
    fireEvent.click(within(card()!).getByRole('button', { name: 'Play it back' }));
    await flush();
    fireEvent.click(screen.getByRole('button', { name: 'Exit to live' }));
    await flush();
    expect(card()).not.toBeNull();
  });

  it('AC12 Dismiss closes the card and it stays closed when the owner visits a recap and returns', async () => {
    mount();
    await flush();
    fireEvent.click(within(card()!).getByRole('button', { name: 'Dismiss' }));
    expect(card()).toBeNull();
    fireEvent.click(within(screen.getByRole('group', { name: 'Arena view' })).getByRole('button', { name: 'Today' }));
    await flush();
    fireEvent.click(screen.getByRole('button', { name: 'Exit to live' }));
    await flush();
    expect(card()).toBeNull();
  });

  it('AC12 brings a dismissed card back, for the new period, when the open page is shown again after 40 minutes', async () => {
    const visibility = (state: 'visible' | 'hidden') => act(() => {
      vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
      document.dispatchEvent(new Event('visibilitychange'));
    });
    const get = vi.spyOn(useAppApi(), 'get');
    mount();
    await flush();
    fireEvent.click(within(card()!).getByRole('button', { name: 'Dismiss' }));
    visibility('hidden');
    vi.setSystemTime(NOW.getTime() + 40 * MIN);
    expect(card()).toBeNull();
    visibility('visible');
    await flush();
    expect(card()).not.toBeNull();
    expect(recapCalls(get).map(periodOf).at(-1)).toEqual({ fromMs: NOW.getTime(), toMs: NOW.getTime() + 40 * MIN });
  });

  it('AC15 takes no focus on open and its buttons are keyboard buttons', async () => {
    mount();
    await flush();
    expect(card()!.contains(document.activeElement)).toBe(false);
    expect(document.activeElement).toBe(document.body);
    for (const name of ['Play it back', 'Dismiss']) {
      const button = within(card()!).getByRole('button', { name }) as HTMLButtonElement;
      expect(button.tagName).toBe('BUTTON');
      expect(button.tabIndex).toBe(0);
    }
  });
});

describe('absent parts and failures (FP-66-AC13, AC14)', () => {
  beforeEach(() => seed(40 * MIN));

  it('AC13 says nothing happened in one line when no run ended or is going', async () => {
    setArenaScenario('arena-empty');
    mount();
    await flush();
    expect(within(card()!).getByText('Nothing happened while you were away.')).toBeTruthy();
    expect(within(card()!).queryByRole('table')).toBeNull();
    expect(within(card()!).queryByRole('list')).toBeNull();
  });

  it('AC14 draws no waiting figure and no patrol line, and no zero in their place, when the waits route and the schedule are missing', async () => {
    setWaitScenario('unsupported');
    setScheduleScenario('refused');
    mount();
    await flush();
    const text = card()!.textContent ?? '';
    expect(text).not.toMatch(/Need you now|Waited|Patrols now/);
    expect(within(card()!).getAllByRole('listitem')).toHaveLength(2);
  });

  it('draws the open-wait count from GET /api/waits with the approval emblem, and none when there are no waits left to count', async () => {
    setWaitScenario('own');
    mount();
    await flush();
    const need = within(card()!).getByText('Need you now').closest('li')!;
    expect(need.querySelector('[data-emblem="approval"]')).not.toBeNull();
    expect(within(need).getByText(/^[1-9]\d*$/)).toBeTruthy();
  });

  it('counts the waits of the card period, in all and for each busy Bot, with its own crest', async () => {
    setWaitScenario('past');
    const get = vi.spyOn(useAppApi(), 'get');
    mount();
    await flush();
    expect(get.mock.calls.map(([path]) => path)).toContain(waitsPath({ fromMs: NOW.getTime() - 40 * MIN, toMs: NOW.getTime() }));
    const waited = within(card()!).getByText('Waited for you').closest('li')!;
    expect(within(waited).getByText('3')).toBeTruthy();
    expect(waited.querySelector('.sa-away__crest--waited')).not.toBeNull();
    expect(within(card()!).getByRole('columnheader', { name: 'Waited' })).toBeTruthy();
    const cells = [...card()!.querySelectorAll('td[data-label="Waited"]')].map((cell) => Number(cell.textContent));
    expect(cells.length).toBeGreaterThan(0);
    expect(cells.reduce((sum, n) => sum + n, 0)).toBeLessThanOrEqual(3);
    expect(Math.max(...cells)).toBeGreaterThan(0);
  });

  it('does not say nothing happened when no run ended but a chat waited or waits', async () => {
    setArenaScenario('arena-empty');
    for (const scenario of ['past', 'own'] as const) {
      setWaitScenario(scenario);
      mount();
      await flush();
      expect(within(card()!).queryByText('Nothing happened while you were away.')).toBeNull();
      expect(within(card()!).getByText('Waited for you')).toBeTruthy();
      cleanup();
    }
  });

  it('a cut-off list is a lower bound with no per-Bot figures, and chats without a reading are said', async () => {
    render(<AwayCard period={{ fromMs: NOW.getTime() - 40 * MIN, toMs: NOW.getTime(), capped: false }} bots={bots} specters={new Map()} onPlay={() => undefined} onDismiss={() => undefined} waited={{ total: 200, truncated: true, unknownCount: 2, byBot: new Map() }} />);
    await flush();
    const waited = within(card()!).getByText('Waited for you').closest('li')!;
    expect(within(waited).getByText('200+')).toBeTruthy();
    expect(within(waited).getByText('2 chats have no recent reading.')).toBeTruthy();
    expect(within(card()!).queryByRole('columnheader', { name: 'Waited' })).toBeNull();
  });

  it('AC14 draws a waiting figure only when its prop is given, and a given zero stays a zero', async () => {
    const get = vi.spyOn(useAppApi(), 'get');
    render(<AwayCard period={{ fromMs: NOW.getTime() - 40 * MIN, toMs: NOW.getTime(), capped: false }} bots={bots} specters={new Map()} onPlay={() => undefined} onDismiss={() => undefined} needYouNow={2} waited={{ total: 0, truncated: false, unknownCount: 0, byBot: new Map() }} />);
    await flush();
    expect(get).toHaveBeenCalledWith(recapPath(NOW.getTime() - 40 * MIN, NOW.getTime()));
    const need = within(card()!).getByText('Need you now').closest('li')!;
    expect(within(need).getByText('2')).toBeTruthy();
    expect(within(within(card()!).getByText('Waited for you').closest('li')!).getByText('0')).toBeTruthy();
  });

  it('shows the patrols of this moment with an emblem and a count each, trouble first', async () => {
    mount();
    await flush();
    const line = within(card()!).getByText('Patrols now').closest('p')!;
    expect(line.textContent).toMatch(/^Patrols now2 down1 lost2 held/);
    expect([...line.querySelectorAll('[data-emblem]')].map((node) => node.getAttribute('data-emblem')).slice(0, 3)).toEqual(['down', 'lost', 'held']);
  });

  it('shows nothing, and no complaint, when the backend has no recap route', async () => {
    setTaskScenario('tasks-unsupported');
    mount();
    await flush();
    expect(card()).toBeNull();
  });

  it('shows one line with Retry when the read fails, and the card once Retry works', async () => {
    setTaskScenario('tasks-failure');
    mount();
    await flush();
    expect(within(card()!).getByText('Could not read what happened while you were away.')).toBeTruthy();
    setTaskScenario('tasks');
    fireEvent.click(within(card()!).getByRole('button', { name: 'Retry' }));
    await flush();
    expect(within(card()!).getAllByText('Runs ended').length).toBeGreaterThan(0);
  });

  it('makes no write request', async () => {
    const post = vi.spyOn(useAppApi(), 'post');
    mount();
    await flush();
    fireEvent.click(within(card()!).getByRole('button', { name: 'Play it back' }));
    await flush();
    expect(post).not.toHaveBeenCalled();
  });
});

describe('on a phone (FP-68)', () => {
  const before = (a: Element | null, b: Element | null) => a !== null && b !== null && (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
  const at = (selector: string) => document.querySelector(selector);

  it('AC01 puts Needs you, the map, the tray and then the card, reads the recap once, and moves back on a desktop window', async () => {
    seed(3 * 60 * MIN);
    setWaitScenario('twelve');
    const turn = stubPhone(true);
    const get = vi.spyOn(useAppApi(), 'get');
    mount();
    await flush();
    const order = ['.sa-arena-toolbar', '.sa-needs-you', '.sa-arena-hud', '.sa-arena-viewport', '.sa-arena-tray', '.sa-away', '.sa-arena-foot'];
    order.slice(1).forEach((part, i) => expect(before(at(order[i]!), at(part)), part).toBe(true));
    expect(document.querySelectorAll('[data-wait]')).toHaveLength(3);
    expect(recapCalls(get)).toHaveLength(1);
    turn(false);
    await flush();
    expect(before(at('.sa-away'), at('.sa-arena-toolbar'))).toBe(true);
    expect(before(at('.sa-arena-rail'), at('.sa-arena-scene'))).toBe(true);
    expect(at('.sa-arena-toolbar .sa-arena-hud')).not.toBeNull();
    expect(document.querySelectorAll('[data-wait]')).toHaveLength(12);
  });

  it('AC12 keeps the counts, the gap line and the buttons, with the table behind a closed By Specter toggle', async () => {
    seed(3 * 60 * MIN);
    stubPhone(true);
    mount();
    await flush();
    const region = within(card()!);
    expect(region.getByRole('list', { name: 'Counts since your last visit' })).toBeTruthy();
    expect(region.getByText(/not collected$/)).toBeTruthy();
    expect(region.getByRole('button', { name: 'Play it back' })).toBeTruthy();
    expect(region.queryByRole('table')).toBeNull();
    const toggle = region.getByText('By Specter').closest('details')!;
    expect(toggle.open).toBe(false);
    toggle.open = true;
    fireEvent(toggle, new Event('toggle'));
    expect(region.getByRole('table')).toBeTruthy();
  });

  it('keeps the card while the task list cannot be read', async () => {
    seed(3 * 60 * MIN);
    stubPhone(true);
    setTaskScenario('tasks-offline');
    mount();
    await flush();
    expect(card()).not.toBeNull();
  });
});
