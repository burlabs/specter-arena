import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { POLL_MS } from '../observatory/usePolled';
import { cueModeOf, useArenaScene } from './useArenaScene';
import type { CueMode } from './useArenaScene';
import type { SceneEnemy, SceneModel } from './sceneModel';

const enemy = (n: number, defeated: boolean, committedXp: number | null = 25): SceneEnemy => ({
  workId: `wrk_${n}`,
  parentId: null,
  title: `Task ${n}`,
  size: 'minion',
  state: defeated ? 'credited' : 'open',
  sizeClass: 'medium',
  runMs: 300_000,
  progress: { kind: 'unknown' },
  parts: null,
  blocked: false,
  engagedBy: [],
  defeated,
  committedXp: defeated ? committedXp : null,
});

const model = (enemies: SceneEnemy[], asOfMs = 1_000): SceneModel => ({
  mode: 'FIXTURE',
  asOfMs,
  specters: [],
  enemies,
  overflow: { enemies: 0, truncated: false },
  coverage: { gaps: 0, unknownBots: 0 },
});

interface Props {
  scene: SceneModel | null;
  at: number | null;
  mode: CueMode;
}

const OWNERS: ReadonlyMap<string, string> = new Map([
  ['wrk_1', 'bot_a'],
  ['wrk_2', 'bot_b'],
]);

const start = (scene: SceneModel | null, at: number | null, mode: CueMode = 'float', owners: ReadonlyMap<string, string> = OWNERS) =>
  renderHook((props: Props) => useArenaScene(props.scene, props.at, props.mode, owners), { initialProps: { scene, at, mode } });

function setVisibility(state: 'hidden' | 'visible') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  document.dispatchEvent(new Event('visibilitychange'));
}

afterEach(() => {
  Reflect.deleteProperty(document, 'visibilityState');
});

describe('useArenaScene', () => {
  it('plays nothing on the first model, even for items that are already defeated', () => {
    const { result } = start(model([enemy(1, true)]), 10_000);
    expect(result.current.cues).toEqual([]);
    expect(result.current.celebrating.size).toBe(0);
  });

  it('plays one cue with the committed XP when an item is seen going from open to defeated', () => {
    const { result, rerender } = start(model([enemy(1, false)]), 10_000);
    rerender({ scene: model([enemy(1, true, 40)], 2_000), at: 10_000 + POLL_MS, mode: 'float' });
    expect(result.current.cues).toHaveLength(1);
    expect(result.current.cues[0]).toMatchObject({ workId: 'wrk_1', bindingId: 'bot_a', committedXp: 40 });
    expect([...result.current.celebrating]).toEqual(['wrk_1']);
    act(() => result.current.complete(result.current.cues[0]!.id));
    expect(result.current.cues).toEqual([]);
    expect(result.current.celebrating.size).toBe(0);
  });

  it('plays nothing for a roster-only change that keeps the same poll', () => {
    const { result, rerender } = start(model([enemy(1, false)]), 10_000);
    rerender({ scene: model([enemy(1, true)], 2_000), at: 10_000, mode: 'float' });
    expect(result.current.cues).toEqual([]);
  });

  it('re-baselines after the tab was hidden and celebrates the next live defeat', () => {
    const { result, rerender } = start(model([enemy(1, false), enemy(2, false)]), 10_000);
    act(() => setVisibility('hidden'));
    act(() => setVisibility('visible'));
    rerender({ scene: model([enemy(1, true), enemy(2, false)], 2_000), at: 10_000 + POLL_MS, mode: 'float' });
    expect(result.current.cues).toEqual([]);
    rerender({ scene: model([enemy(1, true), enemy(2, true)], 3_000), at: 10_000 + 2 * POLL_MS, mode: 'float' });
    expect(result.current.cues.map((cue) => cue.workId)).toEqual(['wrk_2']);
  });

  it('plays nothing after a gap longer than two poll intervals', () => {
    const { result, rerender } = start(model([enemy(1, false)]), 10_000);
    rerender({ scene: model([enemy(1, true)], 2_000), at: 10_000 + 2 * POLL_MS + 1, mode: 'float' });
    expect(result.current.cues).toEqual([]);
  });

  it('plays at most three cues for a burst of five', () => {
    const live = [1, 2, 3, 4, 5].map((n) => enemy(n, false));
    const done = [1, 2, 3, 4, 5].map((n) => enemy(n, true));
    const { result, rerender } = start(model(live), 10_000);
    rerender({ scene: model(done, 2_000), at: 10_000 + POLL_MS, mode: 'float' });
    expect(result.current.cues).toHaveLength(3);
  });

  it('plays nothing when the mode is off, and clears cues that were playing when it turns off', () => {
    const { result, rerender } = start(model([enemy(1, false), enemy(2, false)]), 10_000, 'off');
    rerender({ scene: model([enemy(1, true), enemy(2, false)], 2_000), at: 10_000 + POLL_MS, mode: 'off' });
    expect(result.current.cues).toEqual([]);

    rerender({ scene: model([enemy(1, true), enemy(2, false)], 2_000), at: 10_000 + POLL_MS, mode: 'float' });
    rerender({ scene: model([enemy(1, true), enemy(2, true)], 3_000), at: 10_000 + 2 * POLL_MS, mode: 'float' });
    expect(result.current.cues).toHaveLength(1);
    rerender({ scene: model([enemy(1, true), enemy(2, true)], 3_000), at: 10_000 + 2 * POLL_MS, mode: 'off' });
    expect(result.current.cues).toEqual([]);
  });

  it('waits for data: a null scene or clock plays nothing and keeps no baseline', () => {
    const { result, rerender } = start(null, null);
    rerender({ scene: model([enemy(1, false)]), at: null, mode: 'float' });
    rerender({ scene: model([enemy(1, true)], 2_000), at: 10_000, mode: 'float' });
    expect(result.current.cues).toEqual([]);
  });

  it('starts hidden: the first visible poll after a hidden start is a re-baseline', () => {
    act(() => setVisibility('hidden'));
    const { result, rerender } = start(model([enemy(1, false)]), 10_000);
    act(() => setVisibility('visible'));
    rerender({ scene: model([enemy(1, true)], 2_000), at: 10_000 + POLL_MS, mode: 'float' });
    expect(result.current.cues).toEqual([]);
  });

  it('maps the recipient through the owners map: the cue carries the task owner as bindingId, and null for an unknown owner', () => {
    const { result, rerender } = start(model([enemy(1, false), enemy(2, false), enemy(3, false)]), 10_000);
    rerender({ scene: model([enemy(1, true), enemy(2, true), enemy(3, true)], 2_000), at: 10_000 + POLL_MS, mode: 'float' });
    expect(result.current.cues.map((cue) => [cue.workId, cue.bindingId])).toEqual([
      ['wrk_1', 'bot_a'],
      ['wrk_2', 'bot_b'],
      ['wrk_3', null],
    ]);
  });

  it('gives two tasks of two Bots separate recipients even when they would wear the same hero', () => {
    const { result, rerender } = start(model([enemy(1, false), enemy(2, false)]), 10_000);
    rerender({ scene: model([enemy(1, true), enemy(2, true)], 2_000), at: 10_000 + POLL_MS, mode: 'float' });
    expect(new Set(result.current.cues.map((cue) => cue.bindingId)).size).toBe(2);
  });

  it('makes one cue per task, however many times the same poll is rendered again', () => {
    const { result, rerender } = start(model([enemy(1, false)]), 10_000);
    const done = model([enemy(1, true)], 2_000);
    rerender({ scene: done, at: 10_000 + POLL_MS, mode: 'float' });
    rerender({ scene: { ...done }, at: 10_000 + POLL_MS, mode: 'float' });
    rerender({ scene: model([enemy(1, true)], 3_000), at: 10_000 + 2 * POLL_MS, mode: 'float' });
    expect(result.current.cues.map((cue) => cue.id)).toEqual([`wrk_1@${10_000 + POLL_MS}`]);
  });

  it('keeps the committed credit as the scene recorded it: unknown stays null, never a number', () => {
    const { result, rerender } = start(model([enemy(1, false)]), 10_000);
    rerender({ scene: model([enemy(1, true, null)], 2_000), at: 10_000 + POLL_MS, mode: 'float' });
    expect(result.current.cues[0]?.committedXp).toBeNull();
  });

  it('in static mode shows the cue but plays no defeat animation, and a hidden or paused mode shows none', () => {
    const { result, rerender } = start(model([enemy(1, false)]), 10_000, 'static');
    rerender({ scene: model([enemy(1, true, 12)], 2_000), at: 10_000 + POLL_MS, mode: 'static' });
    expect(result.current.cues).toHaveLength(1);
    expect(result.current.celebrating.size).toBe(0);
    rerender({ scene: model([enemy(1, true, 12)], 2_000), at: 10_000 + POLL_MS, mode: 'off' });
    expect(result.current.cues).toEqual([]);
  });

  it('turning a float cue static keeps it but stops the defeat animation', () => {
    const { result, rerender } = start(model([enemy(1, false)]), 10_000);
    rerender({ scene: model([enemy(1, true)], 2_000), at: 10_000 + POLL_MS, mode: 'float' });
    expect([...result.current.celebrating]).toEqual(['wrk_1']);
    rerender({ scene: model([enemy(1, true)], 2_000), at: 10_000 + POLL_MS, mode: 'static' });
    expect(result.current.cues).toHaveLength(1);
    expect(result.current.celebrating.size).toBe(0);
  });

  it('does not mutate a frozen scene or a frozen owners map', () => {
    const owners = Object.freeze(new Map(OWNERS)) as ReadonlyMap<string, string>;
    const before = Object.freeze(model([Object.freeze(enemy(1, false))]));
    const after = Object.freeze(model([Object.freeze(enemy(1, true, 9))], 2_000));
    const { result, rerender } = start(before, 10_000, 'float', owners);
    rerender({ scene: after, at: 10_000 + POLL_MS, mode: 'float' });
    expect(result.current.cues).toHaveLength(1);
    expect(owners.size).toBe(2);
  });

  describe('rises', () => {
    const risen = (done: number, asOfMs: number): SceneModel => model([{ ...enemy(1, false), progress: { kind: 'milestones', done, total: 4 } }], asOfMs);

    it('reports a milestone rise seen between two visible polls, once, and clears with motion off', () => {
      const { result, rerender } = start(risen(1, 1_000), 10_000);
      expect(result.current.rises).toEqual([]);
      rerender({ scene: risen(2, 2_000), at: 10_000 + POLL_MS, mode: 'float' });
      expect(result.current.rises).toEqual([{ id: `wrk_1@${10_000 + POLL_MS}`, workId: 'wrk_1' }]);
      rerender({ scene: risen(2, 3_000), at: 10_000 + 2 * POLL_MS, mode: 'float' });
      expect(result.current.rises).toHaveLength(1);
      rerender({ scene: risen(2, 3_000), at: 10_000 + 2 * POLL_MS, mode: 'off' });
      expect(result.current.rises).toEqual([]);
    });

    it('reports nothing with motion off, after a hidden tab, or on the first model', () => {
      const off = start(risen(1, 1_000), 10_000, 'off');
      off.rerender({ scene: risen(2, 2_000), at: 10_000 + POLL_MS, mode: 'off' });
      expect(off.result.current.rises).toEqual([]);
      const hidden = start(risen(1, 1_000), 10_000);
      setVisibility('hidden');
      setVisibility('visible');
      hidden.rerender({ scene: risen(2, 2_000), at: 10_000 + POLL_MS, mode: 'float' });
      expect(hidden.result.current.rises).toEqual([]);
    });
  });
});

describe('cueModeOf', () => {
  it.each([
    [{ animate: true, hidden: false, collectorPaused: false }, 'float'],
    [{ animate: false, hidden: false, collectorPaused: false }, 'static'],
    [{ animate: false, hidden: true, collectorPaused: false }, 'off'],
    [{ animate: true, hidden: false, collectorPaused: true }, 'off'],
    [{ animate: false, hidden: false, collectorPaused: true }, 'off'],
  ] as const)('%j is %s', (input, mode) => {
    expect(cueModeOf(input)).toBe(mode);
  });
});
