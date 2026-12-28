import { describe, expect, it } from 'vitest';
import type { Patrol } from './schedule';
import { STALE_AFTER_MS, statusOf } from './status';
import type { PatrolStatus } from './status';
import { patrolOf } from './testData';

const FRESH = 0;

// FP-67-AC06, FP-67-AC08, FP-67-AC09: one case per row of the table, first match wins.
const ROWS: ReadonlyArray<[string, Partial<Patrol>, PatrolStatus]> = [
  ['row 1 running now', { isRunning: true, enabled: false, lastStatus: 'error' }, 'running'],
  ['row 2 paused by the owner', { enabled: false, userPaused: true, nextRunMs: null }, 'resting'],
  ['row 3 one-time job that ran well', { oneTime: true, enabled: false, userPaused: true, parkedAfterRun: true, nextRunMs: null }, 'done'],
  ['row 4 turned off by Crew after failures', { enabled: false, userPaused: false, consecutiveFailures: 4, lastStatus: 'error' }, 'lost'],
  ['row 5 held on the usage limit', { usageLimitHeld: true, lastStatus: 'error' }, 'held'],
  ['row 5 held on the host sign-in', { hostSignInHeld: true, lastStatus: 'error' }, 'held'],
  ['row 6 last run failed', { lastStatus: 'error', consecutiveFailures: 2 }, 'down'],
  ['row 7 set never to run', { neverRuns: true, lastStatus: null, lastRunMs: null, nextRunMs: null }, 'resting'],
  ['row 8 last run well, next run set', { lastStatus: 'ok', nextRunMs: 5 }, 'on-watch'],
  ['row 9 never ran, next run set', { lastStatus: null, lastRunMs: null, nextRunMs: 5 }, 'on-watch'],
  ['row 10 anything else', { lastStatus: 'ok', nextRunMs: null }, 'unknown'],
];

describe('statusOf', () => {
  it.each(ROWS)('%s', (_name, change, expected) => {
    expect(statusOf(patrolOf(change), FRESH)).toBe(expected);
  });

  it('row 0: an answer older than 2 minutes is Unknown before any row, and exactly 2 minutes still counts', () => {
    expect(statusOf(patrolOf({ isRunning: true }), STALE_AFTER_MS + 1)).toBe('unknown');
    expect(statusOf(patrolOf({ isRunning: true }), STALE_AFTER_MS)).toBe('running');
  });

  it('trap: a finished one-time job parked by its own run is Done, never "Paused by you"', () => {
    const finished = patrolOf({ oneTime: true, enabled: false, userPaused: true, parkedAfterRun: true, lastStatus: 'ok', nextRunMs: null });
    expect(statusOf(finished, FRESH)).toBe('done');
    expect(statusOf({ ...finished, parkedAfterRun: false }, FRESH)).toBe('resting');
  });

  it('trap: a failed one-time job is Down, not Lost', () => {
    const failed = patrolOf({ oneTime: true, enabled: false, userPaused: true, parkedAfterRun: true, lastStatus: 'error', consecutiveFailures: 1, nextRunMs: null });
    expect(statusOf(failed, FRESH)).toBe('down');
  });

  it('trap: Held comes before Down, because both read error', () => {
    expect(statusOf(patrolOf({ lastStatus: 'error', usageLimitHeld: true, consecutiveFailures: 3 }), FRESH)).toBe('held');
  });

  it('Lost needs Crew to have turned the job off: an owner pause with failures is Resting, and an enabled failing job is Down', () => {
    expect(statusOf(patrolOf({ enabled: false, userPaused: true, consecutiveFailures: 4, lastStatus: 'error' }), FRESH)).toBe('resting');
    expect(statusOf(patrolOf({ enabled: true, consecutiveFailures: 4, lastStatus: 'error' }), FRESH)).toBe('down');
    expect(statusOf(patrolOf({ enabled: false, userPaused: false, consecutiveFailures: 0, lastStatus: 'ok', nextRunMs: null }), FRESH)).toBe('unknown');
  });

  it('a flag that did not parse reads Unknown, and a missing failure count reads as none', () => {
    for (const key of ['enabled', 'userPaused', 'parkedAfterRun', 'isRunning', 'neverRuns', 'usageLimitHeld', 'hostSignInHeld', 'oneTime'] as const) {
      expect(statusOf(patrolOf({ [key]: null }), FRESH), key).toBe('unknown');
    }
    expect(statusOf(patrolOf({ enabled: false, userPaused: false, consecutiveFailures: null, nextRunMs: null }), FRESH)).toBe('unknown');
  });
});
