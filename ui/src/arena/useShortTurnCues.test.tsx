import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { XpSummaryV1 } from '../contracts/types';
import { POLL_MS } from '../observatory/usePolled';
import type { CueMode } from './useArenaScene';
import { useShortTurnCues } from './useShortTurnCues';

const summary = (bindingId: string, totalXp: number, creditedTaskCount: number): XpSummaryV1 =>
  ({ contractVersion: 2, bindingId, totalXp, level: 1, levelTableVersion: 'levels-1', levelFloorXp: 0, nextLevelXp: 100, acceptedWorkCount: 0, creditedTaskCount, policyVersion: 'xp-policy-3' }) as XpSummaryV1;
const at = (...rows: [string, number, number][]): ReadonlyMap<string, XpSummaryV1> => new Map(rows.map(([id, xp, count]) => [id, summary(id, xp, count)]));

interface Props {
  xp: ReadonlyMap<string, XpSummaryV1>;
  complete: boolean;
  mode: CueMode;
}

const start = (xp: ReadonlyMap<string, XpSummaryV1>, mode: CueMode = 'float', complete = true) => renderHook((props: Props) => useShortTurnCues(props.xp, props.complete, props.mode), { initialProps: { xp, complete, mode } });

function setVisibility(state: 'hidden' | 'visible') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  document.dispatchEvent(new Event('visibilitychange'));
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  Reflect.deleteProperty(document, 'visibilityState');
});

describe('useShortTurnCues', () => {
  it('shows nothing on first load, even for a bot that already holds short-turn credits', () => {
    const { result } = start(at(['bot_a', 30, 10]));
    expect(result.current.cues).toEqual([]);
  });

  it('cues one +3 XP above the recipient when a short-turn credit is recorded, and clears it when it completes', () => {
    const { result, rerender } = start(at(['bot_a', 100, 4], ['bot_b', 50, 2]));
    vi.advanceTimersByTime(POLL_MS);
    rerender({ xp: at(['bot_a', 103, 5], ['bot_b', 50, 2]), complete: true, mode: 'float' });
    expect(result.current.cues.map((cue) => [cue.bindingId, cue.committedXp])).toEqual([['bot_a', 3]]);
    act(() => result.current.complete(result.current.cues[0]!.id));
    expect(result.current.cues).toEqual([]);
  });

  it('cues the same credit once however often the same reading is rendered again', () => {
    const next = at(['bot_a', 103, 5]);
    const { result, rerender } = start(at(['bot_a', 100, 4]));
    vi.advanceTimersByTime(POLL_MS);
    rerender({ xp: next, complete: true, mode: 'float' });
    rerender({ xp: next, complete: true, mode: 'float' });
    rerender({ xp: next, complete: true, mode: 'static' });
    expect(result.current.cues).toHaveLength(1);
  });

  it('cues it once when a later poll repeats the same totals in a new map', () => {
    const { result, rerender } = start(at(['bot_a', 100, 4]));
    vi.advanceTimersByTime(POLL_MS);
    rerender({ xp: at(['bot_a', 103, 5]), complete: true, mode: 'float' });
    act(() => result.current.complete(result.current.cues[0]!.id));
    vi.advanceTimersByTime(POLL_MS);
    rerender({ xp: at(['bot_a', 103, 5]), complete: true, mode: 'float' });
    expect(result.current.cues).toEqual([]);
  });

  it('keeps both cues when two credits land in successive polls before the first clears', () => {
    const { result, rerender } = start(at(['bot_a', 100, 4]));
    vi.advanceTimersByTime(POLL_MS);
    rerender({ xp: at(['bot_a', 103, 5]), complete: true, mode: 'float' });
    vi.advanceTimersByTime(POLL_MS);
    rerender({ xp: at(['bot_a', 106, 6]), complete: true, mode: 'float' });
    expect(result.current.cues.map((cue) => cue.id)).toEqual(['short-turn:bot_a:5', 'short-turn:bot_a:6']);
  });

  it('draws nothing for a poll that follows a hidden tab, and cues again on the next visible poll', () => {
    const { result, rerender } = start(at(['bot_a', 100, 4]));
    setVisibility('hidden');
    vi.advanceTimersByTime(POLL_MS);
    setVisibility('visible');
    rerender({ xp: at(['bot_a', 103, 5]), complete: true, mode: 'float' });
    expect(result.current.cues).toEqual([]);
    vi.advanceTimersByTime(POLL_MS);
    rerender({ xp: at(['bot_a', 106, 6]), complete: true, mode: 'float' });
    expect(result.current.cues.map((cue) => cue.id)).toEqual(['short-turn:bot_a:6']);
  });

  it('draws nothing after a gap of more than two poll intervals', () => {
    const { result, rerender } = start(at(['bot_a', 100, 4]));
    vi.advanceTimersByTime(3 * POLL_MS);
    rerender({ xp: at(['bot_a', 103, 5]), complete: true, mode: 'float' });
    expect(result.current.cues).toEqual([]);
  });

  it('draws nothing for unknown, zero or negative steps', () => {
    const { result, rerender } = start(at(['bot_a', 100, 4]));
    for (const next of [at(['bot_a', 100, 4]), at(['bot_a', 97, 5]), at(['bot_a', 100, 5])]) {
      vi.advanceTimersByTime(POLL_MS);
      rerender({ xp: next, complete: true, mode: 'float' });
    }
    expect(result.current.cues).toEqual([]);
  });

  it('does not treat a bot that appears after an incomplete reading as a credit', () => {
    const { result, rerender } = start(at(), 'float', false);
    vi.advanceTimersByTime(POLL_MS);
    rerender({ xp: at(['bot_a', 3, 1]), complete: true, mode: 'float' });
    expect(result.current.cues).toEqual([]);
  });

  it('shows the cue in static mode and none in off mode, and clears a showing cue when the mode goes off', () => {
    const { result, rerender } = start(at(['bot_a', 100, 4]), 'static');
    vi.advanceTimersByTime(POLL_MS);
    rerender({ xp: at(['bot_a', 103, 5]), complete: true, mode: 'static' });
    expect(result.current.cues).toHaveLength(1);
    rerender({ xp: at(['bot_a', 103, 5]), complete: true, mode: 'off' });
    expect(result.current.cues).toEqual([]);
    vi.advanceTimersByTime(POLL_MS);
    rerender({ xp: at(['bot_a', 106, 6]), complete: true, mode: 'off' });
    expect(result.current.cues).toEqual([]);
  });

  it('does not mutate a frozen reading', () => {
    const before = Object.freeze(at(['bot_a', 100, 4]));
    const after = Object.freeze(at(['bot_a', 103, 5]));
    const { result, rerender } = start(before);
    vi.advanceTimersByTime(POLL_MS);
    expect(() => rerender({ xp: after, complete: true, mode: 'float' })).not.toThrow();
    expect(result.current.cues).toHaveLength(1);
  });
});
