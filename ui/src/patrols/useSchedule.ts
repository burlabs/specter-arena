import { useCallback, useEffect, useState } from 'react';
import { HostApiError, SCHEDULE_PATH, useHostApi } from '../host';
import { usePolled } from '../observatory/usePolled';
import { parseSchedule } from './schedule';
import type { Patrol } from './schedule';

export const SCHEDULE_POLL_MS = 30_000;
const CLOCK_MS = 15_000;

export type ScheduleState =
  | { status: 'loading' }
  /** The grant was refused or the route is missing: the board says so and the rest of the Arena works (FP-67-AC17). */
  | { status: 'unavailable' }
  /** The first read failed for another reason. */
  | { status: 'failed' }
  | { status: 'ready'; patrols: Patrol[]; receivedAtMs: number };

/** 401, 403 and 404, and the host's own refusal, which carries no status. */
export function isRefusal(error: unknown): boolean {
  if (error instanceof HostApiError) return [401, 403, 404].includes(error.status);
  return error instanceof Error && /not permitted|permission/i.test(error.message);
}

/**
 * Reads Crew's schedule with GET only, every 30 seconds while the tab is visible. The answer lives in this hook's memory and nowhere else.
 * `ageMs` grows between reads, so after a failed read the last answer goes Unknown once it is 2 minutes old.
 */
export function useSchedule(): { state: ScheduleState; ageMs: number } {
  const api = useHostApi();
  const load = useCallback(async () => ({ patrols: parseSchedule(await api.getJson<unknown>(SCHEDULE_PATH)), receivedAtMs: Date.now() }), [api]);
  const polled = usePolled(load, 'schedule', SCHEDULE_POLL_MS);
  const [, setTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') setTick((n) => n + 1);
    }, CLOCK_MS);
    return () => clearInterval(timer);
  }, []);
  let state: ScheduleState;
  if (polled.error !== null && isRefusal(polled.error)) state = { status: 'unavailable' };
  else if (polled.data !== null) state = { status: 'ready', ...polled.data };
  else state = polled.error !== null ? { status: 'failed' } : { status: 'loading' };
  return { state, ageMs: state.status === 'ready' ? Math.max(0, Date.now() - state.receivedAtMs) : 0 };
}
