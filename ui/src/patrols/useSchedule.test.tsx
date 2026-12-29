import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HostApiError } from '../host';
import { SCHEDULE_POLL_MS, isRefusal, useSchedule } from './useSchedule';

const client = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('@kirocrew/app-sdk', () => ({ useAppApi: () => client }));

const BODY = { jobs: [{ id: 'a', name: 'Nightly', enabled: true, user_paused: false, parked_after_run: false, last_status: 'ok', last_run_ts: 1, next_run_ts: 2, is_running: false, never_runs: false, usage_limit_held: false, consecutive_failures: 0, cron_expr: '* * * * *', every_secs: null }] };

function setVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
}
const flush = () => act(async () => void (await vi.advanceTimersByTimeAsync(0)));

beforeEach(() => {
  vi.useFakeTimers();
  setVisibility('visible');
  client.get.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
  setVisibility('visible');
});

describe('useSchedule', () => {
  it('reads the one path with GET only, every 30 seconds, and keeps the answer in memory (FP-67-AC03, AC04)', async () => {
    client.get.mockResolvedValue(BODY);
    const { result } = renderHook(() => useSchedule());
    expect(result.current.state.status).toBe('loading');
    await flush();
    expect(result.current.state).toMatchObject({ status: 'ready', patrols: [{ id: 'a' }] });
    await act(() => vi.advanceTimersByTimeAsync(SCHEDULE_POLL_MS));
    expect(client.get.mock.calls).toEqual([['/api/crons'], ['/api/crons']]);
    expect(client.post).not.toHaveBeenCalled();
  });

  it('does not poll while the tab is hidden (FP-67-AC15)', async () => {
    client.get.mockResolvedValue(BODY);
    renderHook(() => useSchedule());
    await flush();
    setVisibility('hidden');
    await act(() => vi.advanceTimersByTimeAsync(SCHEDULE_POLL_MS * 4));
    expect(client.get).toHaveBeenCalledTimes(1);
  });

  it('grows the age between reads and keeps the last answer when a later read fails', async () => {
    client.get.mockResolvedValueOnce(BODY).mockRejectedValue(new HostApiError(500, null));
    const { result } = renderHook(() => useSchedule());
    await flush();
    expect(result.current.ageMs).toBe(0);
    await act(() => vi.advanceTimersByTimeAsync(SCHEDULE_POLL_MS));
    expect(result.current.state.status).toBe('ready');
    expect(result.current.ageMs).toBeGreaterThanOrEqual(SCHEDULE_POLL_MS);
  });

  it.each([401, 403, 404])('says the schedule is not available on a %i', async (status) => {
    client.get.mockRejectedValue(new HostApiError(status, null));
    const { result } = renderHook(() => useSchedule());
    await flush();
    expect(result.current.state.status).toBe('unavailable');
  });

  it('says the schedule is not available when the host refuses the grant with no status, and failed on another first error', async () => {
    client.get.mockRejectedValue(new Error('[app-sdk] App "specter-arena" not permitted to access /api/crons'));
    const refused = renderHook(() => useSchedule());
    await flush();
    expect(refused.result.current.state.status).toBe('unavailable');
    client.get.mockReset();
    client.get.mockRejectedValue(new HostApiError(500, null));
    const failed = renderHook(() => useSchedule());
    await flush();
    expect(failed.result.current.state.status).toBe('failed');
  });

  it('isRefusal reads only 401, 403, 404 and a permission message', () => {
    expect(isRefusal(new HostApiError(503, null))).toBe(false);
    expect(isRefusal(new Error('network down'))).toBe(false);
    expect(isRefusal('x')).toBe(false);
  });
});
