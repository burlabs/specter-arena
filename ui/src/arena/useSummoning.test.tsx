import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SUMMON } from './summoning';
import { COMBAT_REST_MS, PENDING_MAX_MS, useSummoning } from './useSummoning';

const strip = vi.hoisted(() => ({ state: { status: 'ready', url: '/strip.png' } as { status: string; url: string | null } }));
vi.mock('./summoningStrip', () => ({ useSummoningStrip: () => strip.state }));

const IDS = ['bnd_a', 'bnd_b', 'bnd_c'];
const NOW = 5_000_000;

interface Props {
  ids: readonly string[];
  ready: boolean;
  allowed: boolean;
}
const start = (props: Props) => renderHook((p: Props) => useSummoning(p.ids, p.ready, p.allowed), { initialProps: props });

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  strip.state = { status: 'ready', url: '/strip.png' };
});
afterEach(() => vi.useRealTimers());

describe('useSummoning', () => {
  it('plans every drawn Specter on the first render of a ready scene, before anything is painted, with a hold to 2.5 s after each end', () => {
    const { result } = start({ ids: IDS, ready: true, allowed: true });
    expect([...result.current.slots.keys()].sort()).toEqual(IDS);
    expect(result.current.stripUrl).toBe('/strip.png');
    for (const id of IDS) {
      const slot = result.current.slots.get(id);
      expect(slot?.endMs).toBe((slot?.startMs ?? 0) + SUMMON.durationMs);
      expect(result.current.holdUntil.get(id)).toBe((slot?.endMs ?? 0) + COMBAT_REST_MS);
    }
  });

  it('plans nothing while the first scene is not ready, then plans the entrance once it is', () => {
    const { result, rerender } = start({ ids: [], ready: false, allowed: true });
    expect(result.current.slots.size).toBe(0);
    rerender({ ids: IDS, ready: true, allowed: true });
    expect(result.current.slots.size).toBe(3);
  });

  it('plans nothing again for new data, a new array, a new id, or a Specter that leaves and returns', () => {
    const { result, rerender } = start({ ids: IDS, ready: true, allowed: true });
    const first = result.current.slots;
    rerender({ ids: [...IDS], ready: true, allowed: true });
    expect(result.current.slots).toBe(first);
    rerender({ ids: [...IDS, 'bnd_d'], ready: true, allowed: true });
    expect(result.current.slots.has('bnd_d')).toBe(false);
    expect(result.current.holdUntil.has('bnd_d')).toBe(false);
    rerender({ ids: ['bnd_b'], ready: true, allowed: true });
    rerender({ ids: IDS, ready: true, allowed: true });
    expect(result.current.slots.size).toBe(3);
    expect(result.current.slots.get('bnd_a')).toBe(first.get('bnd_a'));
  });

  it('uses the entrance up when the first scene has no Specter: one that appears later shows at once', () => {
    const { result, rerender } = start({ ids: [], ready: true, allowed: true });
    rerender({ ids: ['bnd_a'], ready: true, allowed: true });
    expect(result.current.slots.size).toBe(0);
  });

  it('plans nothing and uses the entrance up when motion is not allowed at the start', () => {
    const { result, rerender } = start({ ids: IDS, ready: true, allowed: false });
    expect(result.current.slots.size).toBe(0);
    expect(result.current.holdUntil.size).toBe(0);
    rerender({ ids: IDS, ready: true, allowed: true });
    expect(result.current.slots.size).toBe(0);
  });

  it('clears the slots and the holds when motion stops mid-play, and does not replay when it resumes', () => {
    const { result, rerender } = start({ ids: IDS, ready: true, allowed: true });
    expect(result.current.slots.size).toBe(3);
    rerender({ ids: IDS, ready: true, allowed: false });
    expect(result.current.slots.size).toBe(0);
    expect(result.current.holdUntil.size).toBe(0);
    rerender({ ids: IDS, ready: true, allowed: true });
    expect(result.current.slots.size).toBe(0);
  });

  it('uses the entrance up when the strip failed, and does not replay when it arrives later', () => {
    strip.state = { status: 'failed', url: null };
    const { result, rerender } = start({ ids: IDS, ready: true, allowed: true });
    expect(result.current.slots.size).toBe(0);
    expect(result.current.pending).toBe(false);
    expect(result.current.stripUrl).toBeNull();
    strip.state = { status: 'ready', url: '/strip.png' };
    rerender({ ids: IDS, ready: true, allowed: true });
    expect(result.current.slots.size).toBe(0);
  });

  it.each([['idle'], ['loading']])('holds the entrance back while the strip is %s and plans it when the strip arrives in time', (status) => {
    strip.state = { status, url: null };
    const { result, rerender } = start({ ids: IDS, ready: true, allowed: true });
    expect(result.current.slots.size).toBe(0);
    expect(result.current.pending).toBe(true);
    vi.setSystemTime(NOW + PENDING_MAX_MS - 1);
    strip.state = { status: 'ready', url: '/strip.png' };
    rerender({ ids: IDS, ready: true, allowed: true });
    expect(result.current.pending).toBe(false);
    expect([...result.current.slots.keys()].sort()).toEqual(IDS);
    expect(result.current.slots.get('bnd_a')?.startMs).toBe(NOW + PENDING_MAX_MS - 1);
  });

  it('gives the entrance up when the strip is still decoding after the wait, and does not replay when it arrives', () => {
    strip.state = { status: 'loading', url: null };
    const { result, rerender } = start({ ids: IDS, ready: true, allowed: true });
    expect(result.current.pending).toBe(true);
    vi.setSystemTime(NOW + PENDING_MAX_MS);
    rerender({ ids: IDS, ready: true, allowed: true });
    expect(result.current.pending).toBe(false);
    expect(result.current.slots.size).toBe(0);
    expect(result.current.stripUrl).toBeNull();
    strip.state = { status: 'ready', url: '/strip.png' };
    rerender({ ids: IDS, ready: true, allowed: true });
    expect(result.current.slots.size).toBe(0);
  });

  it('is never pending without Specters, without motion, or before the scene is ready', () => {
    strip.state = { status: 'loading', url: null };
    expect(start({ ids: [], ready: true, allowed: true }).result.current.pending).toBe(false);
    expect(start({ ids: IDS, ready: true, allowed: false }).result.current.pending).toBe(false);
    expect(start({ ids: IDS, ready: false, allowed: true }).result.current.pending).toBe(false);
  });

  it('removes one Specter on its end but keeps its hold, and ignores an id that has no slot', () => {
    const { result } = start({ ids: IDS, ready: true, allowed: true });
    const holds = result.current.holdUntil;
    act(() => result.current.onEnd('bnd_b'));
    expect([...result.current.slots.keys()].sort()).toEqual(['bnd_a', 'bnd_c']);
    expect(result.current.holdUntil).toBe(holds);
    expect(result.current.holdUntil.has('bnd_b')).toBe(true);
    const before = result.current.slots;
    act(() => result.current.onEnd('nobody'));
    expect(result.current.slots).toBe(before);
    act(() => {
      result.current.onEnd('bnd_a');
      result.current.onEnd('bnd_c');
    });
    expect(result.current.slots.size).toBe(0);
    expect(result.current.holdUntil.size).toBe(3);
  });

  it('keeps the same holdUntil object while nothing changes, so the planner is not restarted', () => {
    const { result, rerender } = start({ ids: IDS, ready: true, allowed: true });
    const hold = result.current.holdUntil;
    rerender({ ids: [...IDS], ready: true, allowed: true });
    expect(result.current.holdUntil).toBe(hold);
  });

  it('starts no timer, even while summoning, and leaves none behind on unmount', () => {
    const { unmount } = start({ ids: IDS, ready: true, allowed: true });
    expect(vi.getTimerCount()).toBe(0);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
