import { setWaitScenario, useAppApi } from '@kirocrew/app-sdk';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WaitItemV1 } from '../contracts/types';
import { POLL_MS } from '../observatory/usePolled';
import { useWaits } from './useWaits';
import { FREED_MS } from './waits';

const flush = async () => {
  for (let i = 0; i < 12; i += 1) await act(async () => void (await vi.advanceTimersByTimeAsync(0)));
};
const tick = async (ms: number) => {
  await act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
  await flush();
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const wait = (n: number): WaitItemV1 => ({
  contractVersion: 1,
  waitId: `wai_${n.toString(16).padStart(24, '0')}`,
  bindingId: `bnd_${n}`,
  source: n % 2 === 0 ? 'bot' : 'helper',
  reasonCode: 'approval-pending',
  startedMs: 1000 - n,
  endedMs: null,
  gapOverlap: false,
  chatKey: `chat-${n}-1`,
});
const reply = (items: WaitItemV1[], unknownCount = 0) => new Response(JSON.stringify({ contractVersion: 1, asOfMs: 2000, items, truncated: false, unknownCount }));

/** Answers each poll from the next entry; the last entry repeats. */
function answers(...replies: (() => Response | Promise<never>)[]) {
  let call = 0;
  return vi.spyOn(useAppApi(), 'get').mockImplementation(() => {
    const next = replies[Math.min(call, replies.length - 1)];
    call += 1;
    return Promise.resolve(next?.());
  });
}

describe('useWaits', () => {
  it('reads GET /api/waits only, longest first, and announces nothing on the first read', async () => {
    const get = answers(() => reply([wait(1), wait(3)]));
    const post = vi.spyOn(useAppApi(), 'post');
    const { result } = renderHook(() => useWaits());
    expect(result.current).toBeNull();
    await flush();
    expect(get.mock.calls.map((call) => call[0])).toEqual(['/apps/specter-arena/api/waits']);
    expect(post).not.toHaveBeenCalled();
    expect(result.current?.items.map((w) => w.waitId)).toEqual([wait(3).waitId, wait(1).waitId]);
    expect(result.current?.fresh).toEqual([]);
    expect(result.current?.stale).toBe(false);
  });

  it('announces only a wait not seen before (FP-65-AC14)', async () => {
    answers(
      () => reply([wait(1)]),
      () => reply([wait(1), wait(2)]),
      () => reply([wait(1), wait(2)]),
    );
    const { result } = renderHook(() => useWaits());
    await flush();
    await tick(POLL_MS);
    expect(result.current?.fresh.map((w) => w.waitId)).toEqual([wait(2).waitId]);
    await tick(POLL_MS);
    expect(result.current?.fresh).toEqual([]);
  });

  it('frees a wait that is gone after a good read, for eight seconds (FP-65-AC11)', async () => {
    answers(
      () => reply([wait(1), wait(2)]),
      () => reply([wait(2)]),
    );
    const { result } = renderHook(() => useWaits());
    await flush();
    await tick(POLL_MS);
    expect(result.current?.freed.map((w) => w.waitId)).toEqual([wait(1).waitId]);
    await tick(FREED_MS + 10);
    expect(result.current?.freed).toEqual([]);
  });

  it('does not free a wait when the unknown count rose, so a lost reading never looks like an answer', async () => {
    answers(
      () => reply([wait(1)]),
      () => reply([], 1),
    );
    const { result } = renderHook(() => useWaits());
    await flush();
    await tick(POLL_MS);
    expect(result.current?.items).toEqual([]);
    expect(result.current?.freed).toEqual([]);
    expect(result.current?.unknownCount).toBe(1);
  });

  it('keeps the last list and marks it stale when a read fails, and frees nothing', async () => {
    answers(
      () => reply([wait(1)]),
      () => Promise.reject(new TypeError('Failed to fetch')),
    );
    const { result } = renderHook(() => useWaits());
    await flush();
    await tick(POLL_MS);
    expect(result.current?.stale).toBe(true);
    expect(result.current?.items.map((w) => w.waitId)).toEqual([wait(1).waitId]);
    expect(result.current?.freed).toEqual([]);
  });

  it('hides the feature when the backend has no waits route', async () => {
    setWaitScenario('unsupported');
    const { result } = renderHook(() => useWaits());
    await flush();
    expect(result.current).toBeNull();
  });

  it('reads the fixture route', async () => {
    setWaitScenario('twelve', 1_800_000_000_000);
    const { result } = renderHook(() => useWaits());
    await flush();
    expect(result.current?.items).toHaveLength(12);
    expect(result.current?.asOfMs).toBe(1_800_000_000_000);
  });
});
