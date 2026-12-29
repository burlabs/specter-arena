import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POLL_MS } from '../observatory/usePolled';
import { LEVEL_UP_MS, useLevelUps } from './useLevelUps';
import type { SceneModel, SceneSpecter, XpReading } from './sceneModel';
import type { CueMode } from './useArenaScene';

const specter = (level: number, xpReading: XpReading = 'ready'): SceneSpecter =>
  ({ bindingId: 'bot_a', displayName: 'A', specterName: 'Vesper', heroId: 'vell', portraitAssetId: null, condition: 'settled', openAttemptIds: [], engagedWorkIds: [], xpTotal: 0, level, xpReading, waitingReason: null }) as SceneSpecter;
const scene = (...specters: SceneSpecter[]): SceneModel => ({ mode: 'FIXTURE', asOfMs: 1, specters, enemies: [], overflow: { enemies: 0, truncated: false }, coverage: { gaps: 0, unknownBots: 0 } });

interface Props {
  scene: SceneModel | null;
  mode: CueMode;
}
const start = (first: SceneModel | null, mode: CueMode = 'float') => renderHook((props: Props) => useLevelUps(props.scene, props.mode), { initialProps: { scene: first, mode } });

function setVisibility(state: 'hidden' | 'visible') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  document.dispatchEvent(new Event('visibilitychange'));
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  Reflect.deleteProperty(document, 'visibilityState');
});

describe('useLevelUps', () => {
  it('shows nothing for a level read on first load, then the new level once for a watched rise, then clears it', () => {
    const { result, rerender } = start(scene(specter(4)));
    expect(result.current.size).toBe(0);
    act(() => void vi.advanceTimersByTime(POLL_MS));
    rerender({ scene: scene(specter(5)), mode: 'float' });
    expect([...result.current]).toEqual([['bot_a', 5]]);
    act(() => void vi.advanceTimersByTime(LEVEL_UP_MS));
    expect(result.current.size).toBe(0);
  });

  it('does not repeat for a scene with the same level', () => {
    const { result, rerender } = start(scene(specter(4)));
    act(() => void vi.advanceTimersByTime(POLL_MS));
    rerender({ scene: scene(specter(5)), mode: 'float' });
    act(() => void vi.advanceTimersByTime(LEVEL_UP_MS));
    act(() => void vi.advanceTimersByTime(POLL_MS));
    rerender({ scene: scene(specter(5)), mode: 'float' });
    expect(result.current.size).toBe(0);
  });

  it('keeps the accent in static mode and shows none in off mode', () => {
    const still = start(scene(specter(4)), 'static');
    act(() => void vi.advanceTimersByTime(POLL_MS));
    still.rerender({ scene: scene(specter(5)), mode: 'static' });
    expect(still.result.current.size).toBe(1);
    const off = start(scene(specter(4)), 'off');
    act(() => void vi.advanceTimersByTime(POLL_MS));
    off.rerender({ scene: scene(specter(5)), mode: 'off' });
    expect(off.result.current.size).toBe(0);
  });

  it('clears an accent that is showing when the mode turns off', () => {
    const { result, rerender } = start(scene(specter(4)));
    act(() => void vi.advanceTimersByTime(POLL_MS));
    rerender({ scene: scene(specter(5)), mode: 'float' });
    rerender({ scene: scene(specter(5)), mode: 'off' });
    expect(result.current.size).toBe(0);
  });

  it('shows nothing after the tab was hidden between the two scenes', () => {
    const { result, rerender } = start(scene(specter(4)));
    act(() => setVisibility('hidden'));
    act(() => setVisibility('visible'));
    act(() => void vi.advanceTimersByTime(POLL_MS));
    rerender({ scene: scene(specter(5)), mode: 'float' });
    expect(result.current.size).toBe(0);
  });

  it('shows nothing after a gap of more than two poll intervals', () => {
    const { result, rerender } = start(scene(specter(4)));
    act(() => void vi.advanceTimersByTime(2 * POLL_MS + 1));
    rerender({ scene: scene(specter(5)), mode: 'float' });
    expect(result.current.size).toBe(0);
  });

  it('never treats a placeholder level 1 as a prior level: loading, failed or truncated-walk readings then ready show nothing', () => {
    for (const reading of ['loading', 'failed'] as const) {
      const { result, rerender } = start(scene(specter(1, reading)));
      act(() => void vi.advanceTimersByTime(POLL_MS));
      rerender({ scene: scene(specter(5)), mode: 'float' });
      expect(result.current.size).toBe(0);
    }
  });

  it('waits for a scene: null then a first scene is a baseline', () => {
    const { result, rerender } = start(null);
    rerender({ scene: scene(specter(4)), mode: 'float' });
    expect(result.current.size).toBe(0);
  });

  it('does not compare again when only the mode changes', () => {
    const { result, rerender } = start(scene(specter(4)));
    act(() => void vi.advanceTimersByTime(POLL_MS));
    const next = scene(specter(5));
    rerender({ scene: next, mode: 'float' });
    act(() => void vi.advanceTimersByTime(LEVEL_UP_MS));
    rerender({ scene: next, mode: 'static' });
    expect(result.current.size).toBe(0);
  });
});
