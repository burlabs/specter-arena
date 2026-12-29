import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveAbilities } from './abilityEligibility';
import { PRACTICE_ABILITIES, PRACTICE_HERO, PRACTICE_TARGET, practiceAbilitiesOf, usePracticeExchange } from './usePracticeExchange';

const status = vi.hoisted(() => ({ value: 'idle' as 'idle' | 'loading' | 'ready' | 'failed' }));
vi.mock('./ultimateAssets', async (importOriginal) => ({ ...(await importOriginal<typeof import('./ultimateAssets')>()), ultimateStatusOf: () => status.value }));

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('usePracticeExchange', () => {
  it('plays the arena timeline once per press and reads nothing from the network', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const { result } = renderHook(() => usePracticeExchange('vell', 'patchling', true));
    act(() => result.current.play('cast'));
    expect(result.current.playing).toBe(true);
    expect(result.current.snapshot.heroes.get(PRACTICE_HERO)?.kind).toBe('cast');
    act(() => result.current.play('attack'));
    expect(result.current.snapshot.heroes.get(PRACTICE_HERO)?.kind).toBe('cast');
    await act(async () => void (await vi.advanceTimersByTimeAsync(610)));
    expect(result.current.snapshot.enemies.get(PRACTICE_TARGET)?.strong).toBe(true);
    await act(async () => void (await vi.advanceTimersByTimeAsync(3_000)));
    expect(result.current.playing).toBe(false);
    expect(result.current.snapshot.heroes.size + result.current.snapshot.enemies.size + result.current.snapshot.counters.size + result.current.snapshot.flinches.size).toBe(0);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('does nothing when motion is off, for an unknown hero, or with no hero, and drops a playing exchange when motion turns off', () => {
    const off = renderHook(() => usePracticeExchange('vell', 'patchling', false));
    act(() => off.result.current.play('attack'));
    expect(off.result.current.playing).toBe(false);
    const unknown = renderHook(() => usePracticeExchange('not-a-hero', 'patchling', true));
    act(() => unknown.result.current.play('attack'));
    expect(unknown.result.current.playing).toBe(false);
    const none = renderHook(() => usePracticeExchange(undefined, 'patchling', true));
    act(() => none.result.current.play('attack'));
    expect(none.result.current.playing).toBe(false);
    const live = renderHook(({ enabled }) => usePracticeExchange('vell', 'patchling', enabled), { initialProps: { enabled: true } });
    act(() => live.result.current.play('attack'));
    expect(live.result.current.playing).toBe(true);
    live.rerender({ enabled: false });
    expect(live.result.current.playing).toBe(false);
  });
});

describe('usePracticeExchange with a Bot\'s own abilities', () => {
  const bot = (level: number) => resolveAbilities({ bindingId: 'bot', level, xpReading: 'ready', mode: 'live' });

  it('refuses a locked Cast and plays Attack at level 1', () => {
    const { result } = renderHook(() => usePracticeExchange('vell', 'patchling', true, bot(1)));
    act(() => result.current.play('cast'));
    expect(result.current.playing).toBe(false);
    act(() => result.current.play('attack'));
    expect(result.current.snapshot.heroes.get(PRACTICE_HERO)?.kind).toBe('attack');
  });

  it('plays Cast at level 2 and refuses an Ultimate before level 5 even when its sheets are ready', () => {
    status.value = 'ready';
    const { result } = renderHook(() => usePracticeExchange('vell', 'patchling', true, bot(2)));
    act(() => result.current.play('ultimate'));
    expect(result.current.playing).toBe(false);
    act(() => result.current.play('cast'));
    expect(result.current.snapshot.heroes.get(PRACTICE_HERO)?.kind).toBe('cast');
  });
});

describe('usePracticeExchange Ultimate', () => {
  it('plays a full Ultimate once the hero sheets are ready, ignores a press while it plays, and ends after the last strike', async () => {
    status.value = 'ready';
    const { result } = renderHook(() => usePracticeExchange('vell', 'patchling', true));
    act(() => result.current.play('ultimate'));
    expect(result.current.playing).toBe(true);
    expect(result.current.snapshot.heroes.get(PRACTICE_HERO)?.kind).toBe('ultimate');
    expect(result.current.snapshot.ultimates.get(PRACTICE_HERO)?.exchangeId).toBe(1);
    act(() => result.current.play('ultimate'));
    act(() => result.current.play('attack'));
    expect(result.current.snapshot.ultimates.get(PRACTICE_HERO)?.exchangeId).toBe(1);
    await act(async () => void (await vi.advanceTimersByTimeAsync(950)));
    expect(result.current.snapshot.enemies.get(PRACTICE_TARGET)).toMatchObject({ strong: true, power: 'ultimate' });
    await act(async () => void (await vi.advanceTimersByTimeAsync(650)));
    expect(result.current.snapshot.ultimates.size).toBe(0);
    expect(result.current.playing).toBe(true);
    await act(async () => void (await vi.advanceTimersByTimeAsync(2_000)));
    expect(result.current.playing).toBe(false);
    expect(result.current.snapshot.heroes.size + result.current.snapshot.ultimates.size + result.current.snapshot.enemies.size + result.current.snapshot.counters.size + result.current.snapshot.flinches.size).toBe(0);
  });

  it('refuses an Ultimate while the sheets are loading or failed, and for a hero with none', () => {
    for (const value of ['idle', 'loading', 'failed'] as const) {
      status.value = value;
      const { result } = renderHook(() => usePracticeExchange('vell', 'patchling', true));
      act(() => result.current.play('ultimate'));
      expect(result.current.playing, value).toBe(false);
      act(() => result.current.play('cast'));
      expect(result.current.playing, value).toBe(true);
    }
    status.value = 'ready';
    const unknown = renderHook(() => usePracticeExchange('not-a-hero', 'patchling', true));
    act(() => unknown.result.current.play('ultimate'));
    expect(unknown.result.current.playing).toBe(false);
  });
});

describe('usePracticeExchange for a hero with no Ultimate', () => {
  it('starts no Ultimate even when sheets read as ready, and leaves Cast playable', () => {
    status.value = 'ready';
    const { result } = renderHook(() => usePracticeExchange('newcomer', 'patchling', true));
    act(() => result.current.play('ultimate'));
    expect(result.current.playing).toBe(false);
  });

  it('keeps Attack refused for a hero with no combat timing, as before', () => {
    const { result } = renderHook(() => usePracticeExchange('newcomer', 'patchling', true));
    act(() => result.current.play('attack'));
    expect(result.current.playing).toBe(false);
  });

  it('derives practice abilities from the hero', () => {
    expect(practiceAbilitiesOf('newcomer').statuses.find((entry) => entry.id === 'ultimate')?.state).toBe('not-implemented');
    expect(practiceAbilitiesOf('vell').statuses.find((entry) => entry.id === 'ultimate')?.state).toBe('available');
    expect(PRACTICE_ABILITIES).toEqual(practiceAbilitiesOf(undefined));
  });
});
