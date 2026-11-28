import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useSummonDelay } from './useSummonDelay';
import type { SummonSlot } from './summoning';

afterEach(() => vi.useRealTimers());

const slot = (startMs: number): SummonSlot => ({ bindingId: 'bnd_a', startMs, endMs: startMs + 1280 });

describe('useSummonDelay', () => {
  it('reads the clock once and keeps the delay through later renders, so a running animation is never moved', () => {
    vi.useFakeTimers({ now: 10_000 });
    const { result, rerender } = renderHook(({ value }) => useSummonDelay(value), { initialProps: { value: slot(10_300) as SummonSlot | null } });
    expect(result.current).toBe(300);
    vi.setSystemTime(10_700);
    rerender({ value: slot(10_300) });
    expect(result.current).toBe(300);
  });

  it('reads the clock again for a different slot, and a fresh mount continues at the right frame', () => {
    vi.useFakeTimers({ now: 10_000 });
    const { result, rerender } = renderHook(({ value }) => useSummonDelay(value), { initialProps: { value: slot(10_300) as SummonSlot | null } });
    vi.setSystemTime(10_500);
    rerender({ value: slot(10_900) });
    expect(result.current).toBe(400);
    const fresh = renderHook(() => useSummonDelay(slot(10_300)));
    expect(fresh.result.current).toBe(-200);
  });

  it('returns null without a slot and forgets the old one', () => {
    vi.useFakeTimers({ now: 10_000 });
    const { result, rerender } = renderHook(({ value }) => useSummonDelay(value), { initialProps: { value: slot(10_300) as SummonSlot | null } });
    rerender({ value: null });
    expect(result.current).toBeNull();
    vi.setSystemTime(10_100);
    rerender({ value: slot(10_300) });
    expect(result.current).toBe(200);
  });
});
