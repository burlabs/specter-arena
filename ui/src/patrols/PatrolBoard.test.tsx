import { fireEvent, render, screen, within } from '@testing-library/react';
import { fixtureNavigations } from '@kirocrew/app-sdk';
import { describe, expect, it } from 'vitest';
import { PatrolBoard } from './PatrolBoard';
import { PatrolMarks } from './PatrolMarks';
import { OLD_FAILURE_MS, layoutOf, rateAll } from './order';
import { lineOf } from './copy';
import type { ScheduleState } from './useSchedule';
import { patrolOf } from './testData';

const NOW = 20 * OLD_FAILURE_MS;
const ready = (patrols = [patrolOf()]): ScheduleState => ({ status: 'ready', patrols, receivedAtMs: NOW });
const board = (patrols = [patrolOf()], ageMs = 0) => <PatrolBoard state={ready(patrols)} rated={rateAll(patrols, ageMs)} nowMs={NOW} />;
const toggle = () => screen.getByRole('button', { name: 'Night patrols' });
/** Renders the board and opens it, the way a person would. */
const openBoard = (patrols = [patrolOf()], ageMs = 0) => {
  const view = render(board(patrols, ageMs));
  fireEvent.click(toggle());
  return view;
};
const tileButtons = (container: HTMLElement) => [...container.querySelectorAll<HTMLButtonElement>('.sa-patrol-tile')];

const MIX = [
  patrolOf({ id: 'w', name: 'Watch' }),
  patrolOf({ id: 'd', name: 'Down job', lastStatus: 'error', consecutiveFailures: 3 }),
  patrolOf({ id: 'l', name: 'Lost job', enabled: false, userPaused: false, consecutiveFailures: 5, lastStatus: 'error' }),
  patrolOf({ id: 'h', name: 'Held job', usageLimitHeld: true }),
  patrolOf({ id: 'r', name: 'Run job', isRunning: true }),
];

describe('PatrolBoard', () => {
  it('starts closed: one summary line with the trouble counts and the check-ins note, no tiles (F2-1, FP-67-AC16)', () => {
    const { container } = render(board(MIX));
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(document.getElementById(toggle().getAttribute('aria-controls') ?? '')?.hidden).toBe(true);
    expect(tileButtons(container)).toHaveLength(0);
    expect(screen.getByRole('status').textContent).toBe('Patrols now: 1 down, 1 lost, 1 held (5 jobs). Bot check-ins are not shown here.');
  });

  it('says no trouble when every patrol is fine, and counts one job in the singular', () => {
    render(board([patrolOf()]));
    expect(screen.getByRole('status').textContent).toBe('Patrols now: no trouble (1 job). Bot check-ins are not shown here.');
  });

  it('opens and closes from the keyboard-operable toggle, which names its panel', () => {
    const { container } = render(board(MIX));
    fireEvent.click(toggle());
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    const panel = document.getElementById(toggle().getAttribute('aria-controls') ?? '');
    expect(panel?.hidden).toBe(false);
    expect(tileButtons(container)).toHaveLength(5);
    expect(toggle().tagName).toBe('BUTTON');
    fireEvent.click(toggle());
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(tileButtons(container)).toHaveLength(0);
  });

  it('lists trouble first with each status name as text (FP-67-AC10, AC14)', () => {
    const { container } = openBoard(MIX);
    const tiles = tileButtons(container);
    expect(tiles.map((tile) => tile.getAttribute('data-patrol'))).toEqual(['d', 'l', 'h', 'r', 'w']);
    expect(within(tiles[0]!).getByText('Down')).toBeTruthy();
    expect(tiles[1]?.textContent).toBe('LostLost jobStopped by Crew after 5 failures');
  });

  it('draws the winged crest on a tile, wider than high', () => {
    const { container } = openBoard(MIX);
    const crest = tileButtons(container)[0]!.querySelector('svg[data-emblem="down"]');
    expect(crest?.getAttribute('viewBox')).toBe('0 0 128 96');
  });

  it('opens the schedule from a tile (FP-67-AC13)', () => {
    const { container } = openBoard(MIX);
    fireEvent.click(tileButtons(container)[0]!);
    expect(fixtureNavigations).toEqual(['/schedule']);
  });

  it('turns every status to Unknown when the answer is older than 2 minutes (FP-67-AC09)', () => {
    openBoard(MIX, 120_001);
    expect(screen.getAllByText('Unknown')).toHaveLength(5);
    expect(screen.getByRole('status').textContent).toMatch(/^Patrols now: 5 unknown \(5 jobs\)\./);
  });

  it('puts old one-time failures behind one summary line that opens to a list (FP-67-AC11)', () => {
    const old = patrolOf({ id: 'o', name: 'Old once', oneTime: true, enabled: false, userPaused: true, parkedAfterRun: true, lastStatus: 'error', lastRunMs: NOW - 3 * OLD_FAILURE_MS, nextRunMs: null });
    const { container } = openBoard([patrolOf(), old]);
    const details = container.querySelector('details');
    expect(details?.querySelector('summary')?.textContent).toBe('1 older one-time job failed more than a day ago.');
    expect(details?.querySelectorAll('li')).toHaveLength(1);
    expect(container.querySelectorAll('.sa-patrol-board__tiles > li')).toHaveLength(2);
  });

  it('says how many patrols the map does not draw (FP-67-AC12)', () => {
    const many = Array.from({ length: 14 }, (_, n) => patrolOf({ id: `p${n}`, name: `Job ${n}` }));
    openBoard(many);
    expect(screen.getByText(/2 patrols are not drawn on the map\./)).toBeTruthy();
    expect(layoutOf(rateAll(many, 0), NOW).marked).toHaveLength(12);
  });

  it('always says that Bot check-ins are not shown (FP-67-AC16)', () => {
    for (const state of [{ status: 'loading' }, { status: 'unavailable' }, { status: 'failed' }, ready([])] as ScheduleState[]) {
      const { unmount } = render(<PatrolBoard state={state} rated={[]} nowMs={NOW} />);
      expect(screen.getByRole('status').textContent).toMatch(/Bot check-ins are not shown here\.$/);
      unmount();
    }
  });

  it('says the schedule is not available when the grant is refused, and shows no tile (FP-67-AC17)', () => {
    render(<PatrolBoard state={{ status: 'unavailable' }} rated={[]} nowMs={NOW} />);
    expect(screen.getByRole('status').textContent).toMatch(/schedule is not available/);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.getByRole('heading', { name: 'Night patrols' })).toBeTruthy();
  });

  it('says so when Crew lists no jobs, and when the first read failed or is loading', () => {
    const empty = render(board([]));
    expect(empty.container.textContent).toMatch(/lists no scheduled jobs/);
    empty.unmount();
    expect(render(<PatrolBoard state={{ status: 'failed' }} rated={[]} nowMs={NOW} />).container.textContent).toMatch(/could not be read/);
  });
});

describe('PatrolMarks', () => {
  it('draws one button per patrol with its name and status in the accessible name, and opens the schedule (FP-67-AC13, AC14)', () => {
    render(<PatrolMarks items={layoutOf(rateAll(MIX, 0), NOW).marked} />);
    const marks = screen.getAllByRole('button');
    expect(marks).toHaveLength(5);
    expect(marks[1]?.getAttribute('aria-label')).toMatch(/^Lost job, Lost, Stopped by Crew/);
    fireEvent.click(marks[0]!);
    expect(fixtureNavigations).toEqual(['/schedule']);
  });

  it('never draws more than the twelve spots', () => {
    const many = rateAll(Array.from({ length: 15 }, (_, n) => patrolOf({ id: `p${n}` })), 0);
    render(<PatrolMarks items={many} />);
    expect(screen.getAllByRole('button')).toHaveLength(12);
  });
});

describe('lineOf', () => {
  it('words each status as the design table does', () => {
    expect(lineOf(patrolOf({ isRunning: true }), 'running')).toBe('Running now');
    expect(lineOf(patrolOf({ enabled: false, userPaused: true }), 'resting')).toBe('Paused by you');
    expect(lineOf(patrolOf({ neverRuns: true }), 'resting')).toBe('No run set');
    expect(lineOf(patrolOf({ usageLimitHeld: true }), 'held')).toBe('Usage limit reached');
    expect(lineOf(patrolOf({ hostSignInHeld: true }), 'held')).toBe('Needs a sign-in');
    expect(lineOf(patrolOf({ consecutiveFailures: 3 }), 'down')).toBe('Failed 3 times in a row');
    expect(lineOf(patrolOf({ consecutiveFailures: 1 }), 'down')).toBe('Failed 1 time in a row');
    expect(lineOf(patrolOf({ oneTime: true, lastRunMs: null }), 'down')).toBe('Failed');
    expect(lineOf(patrolOf({ oneTime: true, lastRunMs: Date.UTC(2026, 11, 19) }), 'down')).toMatch(/^Failed on /);
    expect(lineOf(patrolOf({ oneTime: true }), 'done')).toMatch(/^Ran once, /);
    expect(lineOf(patrolOf({ oneTime: true, lastRunMs: null }), 'done')).toBe('Ran once');
    expect(lineOf(patrolOf({ lastRunMs: null, nextRunMs: null }), 'on-watch')).toBe('Not run yet, next not known');
    expect(lineOf(patrolOf(), 'unknown')).toBe('Next run not known');
    expect(lineOf(patrolOf({ consecutiveFailures: 4 }), 'lost')).toBe('Stopped by Crew after 4 failures');
  });
});
