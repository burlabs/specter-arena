import { useAppApi } from '@kirocrew/app-sdk';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POLL_MS } from '../observatory/usePolled';
import { useWarbands } from './useWarbands';

const tick = async (ms: number) => {
  await act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
  for (let i = 0; i < 12; i += 1) await act(async () => void (await vi.advanceTimersByTimeAsync(0)));
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const items = [{ contractVersion: 1, memberId: `att_${'0'.repeat(24)}`, bindingId: 'bnd_1', state: 'working', sinceMs: null }];
const ok = () => new Response(JSON.stringify({ contractVersion: 1, asOfMs: 2000, items, truncated: false }));
const status = (code: number) => () => new Response(JSON.stringify({ contractVersion: 1, error: 'x' }), { status: code });

/** Answers each poll from the next entry; the last entry repeats. */
function answers(...replies: (() => Response)[]) {
  let call = 0;
  return vi.spyOn(useAppApi(), 'get').mockImplementation(() => {
    const next = replies[Math.min(call, replies.length - 1)];
    call += 1;
    return Promise.resolve(next?.());
  });
}

describe('useWarbands', () => {
  it('reads GET /api/warbands only', async () => {
    const get = answers(ok);
    const { result } = renderHook(() => useWarbands());
    expect(result.current).toBeNull();
    await tick(0);
    expect(get.mock.calls.map((call) => call[0])).toEqual(['/apps/specter-arena/api/warbands']);
    expect(result.current?.items).toHaveLength(1);
    expect(result.current).toMatchObject({ asOfMs: 2000, truncated: false, stale: false });
  });

  it('is hidden when the backend has no such route (FP-69-AC18)', async () => {
    answers(status(404));
    const { result } = renderHook(() => useWarbands());
    await tick(0);
    expect(result.current).toBeNull();
  });

  it('keeps the last answer after a failed read, marks it stale, and clears the mark on the next good one (FP-69-AC18)', async () => {
    answers(ok, status(503), ok);
    const { result } = renderHook(() => useWarbands());
    await tick(0);
    await tick(POLL_MS);
    expect(result.current?.stale).toBe(true);
    expect(result.current?.items).toHaveLength(1);
    await tick(POLL_MS);
    expect(result.current?.stale).toBe(false);
  });

  it('marks a cut list like a stale one', async () => {
    answers(() => new Response(JSON.stringify({ contractVersion: 1, asOfMs: 2000, items, truncated: true })));
    const { result } = renderHook(() => useWarbands());
    await tick(0);
    expect(result.current?.stale).toBe(true);
  });

  it('shows nothing for a body the contract does not allow', async () => {
    answers(() => new Response(JSON.stringify({ contractVersion: 1, asOfMs: 1, items: [{ ...items[0], chatKey: 'chat-1-1' }], truncated: false })));
    const { result } = renderHook(() => useWarbands());
    await tick(0);
    expect(result.current).toBeNull();
  });
});
