import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { levelSnapshotsOf, nextLevelUps } from './levelUps';
import type { SceneEnemy, SceneModel, SceneSpecter } from './sceneModel';
import type { MilestoneRise } from './useArenaScene';
import { useArenaExchanges } from './useArenaExchanges';

const hero = (id: string, level: number, over: Partial<SceneSpecter> = {}): SceneSpecter => ({
  bindingId: id, displayName: id, specterName: id, heroId: 'vell', portraitAssetId: null, condition: 'working', openAttemptIds: [], engagedWorkIds: ['w1'], xpTotal: 0, level, xpReading: 'ready', waitingReason: null, ...over,
});
const minion = (id: string): SceneEnemy => ({ workId: id, parentId: null, title: id, size: 'minion', state: 'open', sizeClass: 'medium', runMs: 300_000, progress: { kind: 'unknown' }, parts: null, blocked: false, engagedBy: [], defeated: false, committedXp: null });
const model = (specters: SceneSpecter[], mode: SceneModel['mode'] = 'FIXTURE'): SceneModel => ({ mode, asOfMs: 1, specters, enemies: [minion('w1')], overflow: { enemies: 0, truncated: false }, coverage: { gaps: 0, unknownBots: 0 } });
const rise: MilestoneRise = { id: 'r1', workId: 'w1' } as MilestoneRise;

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('useArenaExchanges level gating', () => {
  it('lets a level 1 Bot attack only across a long run, with a milestone playing as a recoil alone', () => {
    const { result } = renderHook(() => useArenaExchanges(model([hero('a', 1)]), true, [rise]));
    const kinds = new Set<string>();
    for (let step = 0; step < 600; step += 1) {
      act(() => void vi.advanceTimersByTime(100));
      const view = result.current.heroes.get('a');
      if (view !== undefined) kinds.add(view.kind);
    }
    expect([...kinds]).toEqual(['attack']);
  });

  it('plays a milestone cast for a level 3 Bot', () => {
    const { result } = renderHook(() => useArenaExchanges(model([hero('a', 3)]), true, [rise]));
    expect(result.current.heroes.get('a')).toMatchObject({ kind: 'cast' });
  });

  it('plays Attack only for a recorded scene, whatever level it carries', () => {
    const { result } = renderHook(() => useArenaExchanges(model([hero('a', 10)], 'RECORDED'), true, []));
    const kinds = new Set<string>();
    for (let step = 0; step < 900; step += 1) {
      act(() => void vi.advanceTimersByTime(100));
      const view = result.current.heroes.get('a');
      if (view !== undefined) kinds.add(view.kind);
    }
    expect([...kinds]).toEqual(['attack']);
  });

  it('keeps the gate across pause and resume', () => {
    const scene = model([hero('a', 1)]);
    const { result, rerender } = renderHook((props: { on: boolean }) => useArenaExchanges(scene, props.on, [rise]), { initialProps: { on: true } });
    rerender({ on: false });
    expect(result.current.heroes.size).toBe(0);
    rerender({ on: true });
    expect(result.current.heroes.get('a')?.kind ?? 'attack').toBe('attack');
  });
});

describe('unlocks never raise a cue on a first read', () => {
  it('shows no level-up for a level 10 Bot read for the first time', () => {
    const next = levelSnapshotsOf(model([hero('a', 10)]));
    expect(nextLevelUps(null, next, { visibleSincePrev: true, gapMs: 15_000, pollMs: 15_000 })).toEqual([]);
  });
});
