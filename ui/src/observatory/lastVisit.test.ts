import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AWAY_MAX_MS, AWAY_MIN_MS, LAST_VISIT_KEY, awayPeriodOf, readLastVisit, useLastVisitClock, writeLastVisit } from './lastVisit';

const NOW = Date.UTC(2026, 11, 28, 9, 0);
const MIN = 60_000;
const stored = () => JSON.parse(window.localStorage.getItem(LAST_VISIT_KEY) ?? 'null') as { v: number; atMs: number } | null;
const seed = (value: unknown) => window.localStorage.setItem(LAST_VISIT_KEY, typeof value === 'string' ? value : JSON.stringify(value));
const visibility = (state: 'visible' | 'hidden') => {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
  document.dispatchEvent(new Event('visibilitychange'));
};

beforeEach(() => {
  window.localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('awayPeriodOf (FP-66-AC01, AC02, AC03)', () => {
  it('AC01 qualifies at exactly 30 minutes and not a millisecond sooner', () => {
    expect(awayPeriodOf(NOW - AWAY_MIN_MS, NOW)).toEqual({ fromMs: NOW - AWAY_MIN_MS, toMs: NOW, capped: false });
    expect(awayPeriodOf(NOW - AWAY_MIN_MS + 1, NOW)).toBeNull();
  });

  it('AC02 gives no period for a first visit or a time in the future', () => {
    expect(awayPeriodOf(null, NOW)).toBeNull();
    expect(awayPeriodOf(NOW + MIN, NOW)).toBeNull();
  });

  it('AC03 caps an absence over 7 days to the last 7 days; exactly 7 days is not capped', () => {
    expect(awayPeriodOf(NOW - AWAY_MAX_MS, NOW)).toEqual({ fromMs: NOW - AWAY_MAX_MS, toMs: NOW, capped: false });
    expect(awayPeriodOf(NOW - AWAY_MAX_MS - 1, NOW)).toEqual({ fromMs: NOW - AWAY_MAX_MS, toMs: NOW, capped: true });
    expect(awayPeriodOf(0, NOW)?.capped).toBe(true);
  });
});

describe('readLastVisit (FP-66-AC02)', () => {
  it('is null when missing, invalid, a wrong version, a wrong type or in the future', () => {
    expect(readLastVisit(NOW)).toBeNull();
    for (const bad of ['{nope', '7', 'null', { v: 2, atMs: 1 }, { v: 1, atMs: '1' }, { v: 1, atMs: 1.5 }, { v: 1, atMs: -1 }, { v: 1, atMs: NOW + 1 }]) {
      seed(bad);
      expect(readLastVisit(NOW), JSON.stringify(bad)).toBeNull();
    }
  });

  it('reads a valid time, including one equal to now', () => {
    seed({ v: 1, atMs: NOW - 5 * MIN });
    expect(readLastVisit(NOW)).toBe(NOW - 5 * MIN);
    seed({ v: 1, atMs: NOW });
    expect(readLastVisit(NOW)).toBe(NOW);
  });

  it('is null, not an error, when storage throws or is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    expect(readLastVisit(NOW)).toBeNull();
    vi.restoreAllMocks();
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(readLastVisit(NOW)).toBeNull();
  });
});

describe('writeLastVisit (FP-66-AC04, AC05)', () => {
  it('AC04 only ever moves forward with the clock', () => {
    writeLastVisit(NOW);
    writeLastVisit(NOW + MIN);
    expect(stored()).toEqual({ v: 1, atMs: NOW + MIN });
    writeLastVisit(NOW + MIN);
    expect(stored()).toEqual({ v: 1, atMs: NOW + MIN });
  });

  it('overwrites a stored time in the future', () => {
    seed({ v: 1, atMs: NOW + 99 * MIN });
    writeLastVisit(NOW);
    expect(stored()).toEqual({ v: 1, atMs: NOW });
  });

  it('survives a refused write and blocked storage', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    expect(() => writeLastVisit(NOW)).not.toThrow();
    vi.restoreAllMocks();
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(() => writeLastVisit(NOW)).not.toThrow();
  });

  it('AC05 two tabs: each write is at least the other tab\'s last one, so a third tab sees no gap', () => {
    const tabA = () => {
      writeLastVisit(Date.now());
      return stored()?.atMs ?? 0;
    };
    const first = tabA(); // tab A
    vi.setSystemTime(NOW + MIN);
    const second = tabA(); // tab B, the same writer code
    vi.setSystemTime(NOW + 2 * MIN);
    expect(readLastVisit(Date.now())).toBe(second);
    expect(second).toBeGreaterThan(first);
    expect(awayPeriodOf(readLastVisit(Date.now()), Date.now())).toBeNull();
  });
});

describe('useLastVisitClock (FP-66-AC04, AC05)', () => {
  it('AC04 writes nothing on open, then every 60 s while visible', () => {
    renderHook(() => useLastVisitClock(true));
    expect(stored()).toBeNull();
    vi.advanceTimersByTime(60_000);
    expect(stored()?.atMs).toBe(NOW + 60_000);
    vi.advanceTimersByTime(60_000);
    expect(stored()?.atMs).toBe(NOW + 120_000);
  });

  it('AC04 writes when the tab is hidden, and a hidden tab writes nothing on its timer', () => {
    renderHook(() => useLastVisitClock(true));
    vi.advanceTimersByTime(30_000);
    visibility('hidden');
    expect(stored()?.atMs).toBe(NOW + 30_000);
    vi.advanceTimersByTime(120_000);
    expect(stored()?.atMs).toBe(NOW + 30_000);
    visibility('visible');
    vi.advanceTimersByTime(60_000);
    expect(stored()?.atMs).toBe(NOW + 180_000);
  });

  it('AC12 reports the absence when a tab hidden for 30 minutes is shown again, once', () => {
    const onReturn = vi.fn();
    renderHook(() => useLastVisitClock(true, onReturn));
    visibility('hidden');
    vi.advanceTimersByTime(AWAY_MIN_MS);
    expect(onReturn).not.toHaveBeenCalled();
    visibility('visible');
    expect(onReturn).toHaveBeenCalledExactlyOnceWith({ fromMs: NOW, toMs: NOW + AWAY_MIN_MS, capped: false });
    vi.advanceTimersByTime(5 * MIN);
    expect(onReturn).toHaveBeenCalledTimes(1);
  });

  it('AC12 reports the absence when the computer slept with the tab visible', () => {
    const onReturn = vi.fn();
    renderHook(() => useLastVisitClock(true, onReturn));
    vi.advanceTimersByTime(MIN);
    vi.setSystemTime(NOW + 180 * MIN); // sleep: the clock jumps, no timer ran
    vi.advanceTimersByTime(MIN);
    expect(onReturn).toHaveBeenCalledExactlyOnceWith({ fromMs: NOW + MIN, toMs: NOW + 181 * MIN, capped: false });
  });

  it('reports nothing for a short absence, or when another tab was watched meanwhile', () => {
    const onReturn = vi.fn();
    renderHook(() => useLastVisitClock(true, onReturn));
    visibility('hidden');
    vi.advanceTimersByTime(AWAY_MIN_MS - 1);
    visibility('visible');
    visibility('hidden');
    vi.advanceTimersByTime(3 * AWAY_MIN_MS);
    writeLastVisit(Date.now() - MIN); // the other tab
    visibility('visible');
    expect(onReturn).not.toHaveBeenCalled();
  });

  it('writes when the page is left', () => {
    renderHook(() => useLastVisitClock(true));
    vi.advanceTimersByTime(10_000);
    window.dispatchEvent(new Event('pagehide'));
    expect(stored()?.atMs).toBe(NOW + 10_000);
  });

  it('is off while inactive and stops on unmount', () => {
    const { rerender, unmount } = renderHook(({ active }) => useLastVisitClock(active), { initialProps: { active: false } });
    vi.advanceTimersByTime(120_000);
    expect(stored()).toBeNull();
    rerender({ active: true });
    unmount();
    vi.advanceTimersByTime(120_000);
    expect(stored()).toBeNull();
  });
});
