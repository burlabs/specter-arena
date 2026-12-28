import { describe, expect, it } from 'vitest';
import { parseSchedule } from './schedule';

const job = (extra: Record<string, unknown> = {}) => ({
  id: 'a',
  name: 'Nightly',
  enabled: true,
  user_paused: false,
  parked_after_run: false,
  last_status: 'ok',
  last_run_ts: 100,
  next_run_ts: 200.5,
  is_running: false,
  never_runs: false,
  usage_limit_held: false,
  consecutive_failures: 2,
  cron_expr: '0 3 * * *',
  every_secs: null,
  ...extra,
});

describe('parseSchedule', () => {
  it('keeps the listed fields, turns seconds into milliseconds, and reads a missing host sign-in as false', () => {
    expect(parseSchedule({ jobs: [job()] })).toEqual([
      {
        id: 'a',
        name: 'Nightly',
        enabled: true,
        userPaused: false,
        parkedAfterRun: false,
        lastStatus: 'ok',
        lastRunMs: 100_000,
        nextRunMs: 200_500,
        isRunning: false,
        neverRuns: false,
        usageLimitHeld: false,
        hostSignInHeld: false,
        consecutiveFailures: 2,
        oneTime: false,
      },
    ]);
  });

  it('copies nothing else: no prompt, command, result, message or error, and no schedule text (FP-67-AC05)', () => {
    const [patrol] = parseSchedule({ jobs: [job({ prompt: 'p', command: 'c', result: 'r', message: 'm', last_error: 'e', app: 'x' })] });
    expect(Object.keys(patrol ?? {}).sort()).toEqual(
      ['consecutiveFailures', 'enabled', 'hostSignInHeld', 'id', 'isRunning', 'lastRunMs', 'lastStatus', 'name', 'neverRuns', 'nextRunMs', 'oneTime', 'parkedAfterRun', 'usageLimitHeld', 'userPaused'].sort(),
    );
    expect(JSON.stringify(patrol)).not.toMatch(/\bprompt\b|0 3/);
  });

  it('derives one-time from both schedule fields being null, then drops them', () => {
    expect(parseSchedule({ jobs: [job({ cron_expr: null, every_secs: null })] })[0]?.oneTime).toBe(true);
    expect(parseSchedule({ jobs: [job({ cron_expr: null, every_secs: 300 })] })[0]?.oneTime).toBe(false);
    expect(parseSchedule({ jobs: [job({ cron_expr: undefined, every_secs: undefined })] })[0]?.oneTime).toBeNull();
  });

  it('skips a job without an id and a non-object, and turns a wrong type into null', () => {
    const parsed = parseSchedule({ jobs: [{ name: 'no id' }, 'junk', null, job({ id: 'b', name: 7, enabled: 'yes', last_status: 'weird', last_run_ts: 'x', consecutive_failures: -1, host_sign_in_held: 3 })] });
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({ id: 'b', name: null, enabled: null, lastStatus: null, lastRunMs: null, consecutiveFailures: null, hostSignInHeld: null });
  });

  it('answers an empty list for any body that is not a jobs list', () => {
    for (const body of [null, 'x', 4, [], {}, { jobs: 'no' }]) expect(parseSchedule(body)).toEqual([]);
  });
});
