import type { Patrol } from './schedule';

export type PatrolStatus = 'on-watch' | 'running' | 'resting' | 'held' | 'down' | 'lost' | 'done' | 'unknown';

/** An answer older than this is Unknown before any row is read (FP-67-AC09). */
export const STALE_AFTER_MS = 120_000;

/**
 * One status per job: the first matching row of the table in `design.md` (FP-67-AC06). Pure; age is an argument.
 * Row 0 also covers a job whose flags did not parse (a null where a true or false is needed).
 */
export function statusOf(job: Patrol, ageMs: number): PatrolStatus {
  const { enabled, userPaused, parkedAfterRun, isRunning, neverRuns, usageLimitHeld, hostSignInHeld, oneTime } = job;
  if (ageMs > STALE_AFTER_MS) return 'unknown';
  if (enabled === null || userPaused === null || parkedAfterRun === null || isRunning === null || neverRuns === null || usageLimitHeld === null || hostSignInHeld === null || oneTime === null) return 'unknown';
  if (isRunning) return 'running';
  // Without `!parkedAfterRun`, a finished one-time job (Crew parks it with user_paused set) would read "Paused by you".
  if (!enabled && userPaused && !parkedAfterRun) return 'resting';
  if (oneTime && job.lastRunMs !== null && job.lastStatus === 'ok') return 'done';
  if (!enabled && !userPaused && (job.consecutiveFailures ?? 0) > 0) return 'lost';
  if (usageLimitHeld || hostSignInHeld) return 'held';
  // A failed one-time job is Down, not Lost. Rows 5 and 6 both read `error`, so Held comes first.
  if (job.lastStatus === 'error') return 'down';
  if (neverRuns) return 'resting';
  if (job.lastStatus === 'ok' && job.nextRunMs !== null) return 'on-watch';
  if (job.lastStatus === null && job.lastRunMs === null && job.nextRunMs !== null) return 'on-watch';
  return 'unknown';
}
