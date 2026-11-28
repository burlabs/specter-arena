import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FIRST_ULTIMATE_DELAY_MS, ROTATION, ULTIMATE_WARM_LEAD_MS, nextSeed, seedOf } from './exchangePlanner';
import type { SceneEnemy, SceneModel, SceneSpecter } from './sceneModel';
import { useArenaExchanges } from './useArenaExchanges';

const assets = vi.hoisted(() => ({ state: { ready: new Set<string>(), failed: new Set<string>() }, warm: vi.fn() }));
vi.mock('./ultimateAssets', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./ultimateAssets')>()),
  useUltimateAssets: () => assets.state,
  warmUltimate: (heroId: string) => assets.warm(heroId),
}));

const hero = (id: string, work: string[]): SceneSpecter => ({
  bindingId: id, displayName: id, specterName: id, heroId: 'vell', portraitAssetId: null, condition: 'working', openAttemptIds: [], engagedWorkIds: work, xpTotal: 0, level: 1, xpReading: 'ready', waitingReason: null,
});
const minion = (id: string): SceneEnemy => ({ workId: id, parentId: null, title: id, size: 'minion', state: 'open', sizeClass: 'medium', runMs: 300_000, progress: { kind: 'unknown' }, parts: null, blocked: false, engagedBy: [], defeated: false, committedXp: null });
const model = (specters: SceneSpecter[], enemies: SceneEnemy[]): SceneModel => ({ mode: 'FIXTURE', asOfMs: 1, specters, enemies, overflow: { enemies: 0, truncated: false }, coverage: { gaps: 0, unknownBots: 0 } });

/** A binding id whose seeded first rotation step is `step`, so a test can start a Specter at a known place. */
const bindingAt = (step: number): string => {
  for (let index = 0; index < 500; index += 1) if (seedOf(`bot-${index}:rot`) % ROTATION.length === step) return `bot-${index}`;
  throw new Error(`no binding starts at step ${step}`);
};
const firstReadyMs = (bindingId: string): number => FIRST_ULTIMATE_DELAY_MS[0] + (nextSeed(seedOf(`${bindingId}:rot`)) % (FIRST_ULTIMATE_DELAY_MS[1] - FIRST_ULTIMATE_DELAY_MS[0] + 1));

beforeEach(() => {
  vi.useFakeTimers();
  assets.state = { ready: new Set(), failed: new Set() };
  assets.warm.mockReset();
});
afterEach(() => vi.useRealTimers());

describe('useArenaExchanges warm-ahead', () => {
  it('requests no sheet at mount, and none while no Specter is at an Ultimate step', () => {
    const id = bindingAt(0);
    renderHook(() => useArenaExchanges(model([hero(id, ['w1'])], [minion('w1')]), true, []));
    expect(assets.warm).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(3_000));
    expect(assets.warm).not.toHaveBeenCalled();
  });

  it('requests a hero’s sheets only once its Ultimate is due within six seconds, and never before', () => {
    const id = bindingAt(5);
    const readyIn = firstReadyMs(id);
    renderHook(() => useArenaExchanges(model([hero(id, ['w1'])], [minion('w1')]), true, []));
    act(() => void vi.advanceTimersByTime(readyIn - ULTIMATE_WARM_LEAD_MS - 1_000));
    expect(assets.warm).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(8_000));
    expect(assets.warm).toHaveBeenCalledWith('vell');
    expect(new Set(assets.warm.mock.calls.map((call) => call[0]))).toEqual(new Set(['vell']));
  });

  it('plays the Ultimate once its sheets are ready, with the layer and the hit in the snapshot', () => {
    const id = bindingAt(5);
    assets.state = { ready: new Set(['vell']), failed: new Set() };
    const { result } = renderHook(() => useArenaExchanges(model([hero(id, ['w1'])], [minion('w1')]), true, []));
    let seen = false;
    let hit: string | undefined;
    for (let ms = 0; ms < 60_000 && !seen; ms += 50) {
      act(() => void vi.advanceTimersByTime(50));
      if (result.current.ultimates.has(id)) {
        seen = true;
        expect(result.current.heroes.get(id)).toMatchObject({ kind: 'ultimate', workId: 'w1' });
      }
    }
    expect(seen).toBe(true);
    for (let ms = 0; ms < 2_500 && hit === undefined; ms += 20) {
      act(() => void vi.advanceTimersByTime(20));
      hit = result.current.enemies.get('w1')?.power;
    }
    expect(hit).toBe('ultimate');
  });

  it('plays the existing Cast instead when the hero’s sheets failed, and never an Ultimate', () => {
    const id = bindingAt(5);
    assets.state = { ready: new Set(), failed: new Set(['vell']) };
    const { result } = renderHook(() => useArenaExchanges(model([hero(id, ['w1'])], [minion('w1')]), true, []));
    const kinds = new Set<string>();
    for (let ms = 0; ms < 40_000; ms += 50) {
      act(() => void vi.advanceTimersByTime(50));
      const kind = result.current.heroes.get(id)?.kind;
      if (kind !== undefined) kinds.add(kind);
      expect(result.current.ultimates.size).toBe(0);
    }
    expect(kinds.has('cast')).toBe(true);
    expect(kinds.has('ultimate')).toBe(false);
  });
});

describe('useArenaExchanges when it must play nothing', () => {
  it('draws nothing and requests nothing when disabled (reduced motion, hidden page, pause, paused collector), and clears its timer', () => {
    const id = bindingAt(5);
    assets.state = { ready: new Set(['vell']), failed: new Set() };
    const { result, rerender, unmount } = renderHook((props: { on: boolean }) => useArenaExchanges(model([hero(id, ['w1'])], [minion('w1')]), props.on, []), { initialProps: { on: false } });
    act(() => void vi.advanceTimersByTime(60_000));
    expect(result.current.heroes.size + result.current.ultimates.size + result.current.enemies.size).toBe(0);
    expect(assets.warm).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    rerender({ on: true });
    expect(vi.getTimerCount()).toBe(1);
    rerender({ on: false });
    expect(vi.getTimerCount()).toBe(0);
    expect(result.current.ultimates.size).toBe(0);
    unmount();
  });

  it('drops a playing Ultimate when animation is turned off, and starts the rotation afresh on resume', () => {
    const id = bindingAt(5);
    assets.state = { ready: new Set(['vell']), failed: new Set() };
    const { result, rerender } = renderHook((props: { on: boolean }) => useArenaExchanges(model([hero(id, ['w1'])], [minion('w1')]), props.on, []), { initialProps: { on: true } });
    for (let ms = 0; ms < 60_000 && !result.current.ultimates.has(id); ms += 50) act(() => void vi.advanceTimersByTime(50));
    expect(result.current.ultimates.has(id)).toBe(true);
    rerender({ on: false });
    expect(result.current.ultimates.size).toBe(0);
    act(() => void vi.advanceTimersByTime(30_000));
    rerender({ on: true });
    expect(result.current.ultimates.size).toBe(0);
    expect(result.current.heroes.size).toBe(0);
  });

  it('keeps a held Specter still until its hold time, and passes the hold through the fourth argument', () => {
    const id = bindingAt(0);
    const hold = new Map([[id, Date.now() + 20_000]]);
    const { result } = renderHook(() => useArenaExchanges(model([hero(id, ['w1'])], [minion('w1')]), true, [], hold));
    for (let ms = 0; ms < 19_900; ms += 100) {
      act(() => void vi.advanceTimersByTime(100));
      expect(result.current.heroes.size).toBe(0);
    }
    let started = false;
    for (let ms = 0; ms < 10_000 && !started; ms += 100) {
      act(() => void vi.advanceTimersByTime(100));
      started = result.current.heroes.size > 0;
    }
    expect(started).toBe(true);
  });
});
