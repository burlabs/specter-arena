// SPECTER-FIXTURE-ONLY: the FIXTURE `GET /api/crons` for the preview harness and unit tests; never imported by ui/src.
import { SCHEDULE_PATH } from '../src/host/paths.ts';

/** Text that must never reach the page: Crew's answer carries it, the parser must drop it (FP-67-AC05). */
export const SECRET_FIXTURE_TEXT = 'SECRET-FIXTURE-do-not-copy';

export type ScheduleScenarioName = 'default' | 'refused' | 'empty' | 'broken';

let override: ScheduleScenarioName | null = null;

/** Unit-test seam: null goes back to `?schedule=` on the page URL, then `default`. */
export function setScheduleScenario(name: ScheduleScenarioName | null): void {
  override = name;
}

function activeScenario(): ScheduleScenarioName {
  if (override !== null) return override;
  const requested = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('schedule');
  return requested === 'refused' || requested === 'empty' || requested === 'broken' ? requested : 'default';
}

const HOUR_S = 3600;
const DAY_S = 86_400;

interface JobSpec {
  id: string;
  name: string;
  /** The status row this job is built to hit. */
  row: number;
  fields: Record<string, unknown>;
}

const base = {
  enabled: true,
  user_paused: false,
  parked_after_run: false,
  last_status: 'ok',
  is_running: false,
  never_runs: false,
  usage_limit_held: false,
  host_sign_in_held: false,
  consecutive_failures: 0,
  cron_expr: '0 3 * * *',
  every_secs: null,
};

/** One job per row of the status table, plus a second Held, a recent and two old one-time failures, and one carrying secret-looking text. */
export function scheduleJobs(nowMs: number = Date.now()): Record<string, unknown>[] {
  const s = Math.floor(nowMs / 1000);
  const specs: JobSpec[] = [
    { id: 'job-running', name: 'Index rebuild', row: 1, fields: { is_running: true, last_run_ts: s - 60, next_run_ts: s + DAY_S } },
    { id: 'job-paused', name: 'Weekly digest', row: 2, fields: { enabled: false, user_paused: true, last_run_ts: s - 2 * DAY_S, next_run_ts: null } },
    { id: 'job-done', name: 'Migrate notes once', row: 3, fields: { enabled: false, user_paused: true, parked_after_run: true, cron_expr: null, every_secs: null, last_run_ts: s - 5 * HOUR_S, next_run_ts: null } },
    { id: 'job-lost', name: 'Sync calendar', row: 4, fields: { enabled: false, user_paused: false, last_status: 'error', consecutive_failures: 5, last_run_ts: s - DAY_S, next_run_ts: null } },
    { id: 'job-held-usage', name: 'Summarize inbox', row: 5, fields: { usage_limit_held: true, last_status: 'error', last_run_ts: s - HOUR_S, next_run_ts: s + HOUR_S } },
    { id: 'job-held-signin', name: 'Pull issues', row: 5, fields: { host_sign_in_held: true, last_status: 'error', last_run_ts: s - HOUR_S, next_run_ts: s + HOUR_S } },
    { id: 'job-down', name: 'Backup check', row: 6, fields: { last_status: 'error', consecutive_failures: 3, last_run_ts: s - 3 * HOUR_S, next_run_ts: s + HOUR_S } },
    { id: 'job-down-once-new', name: 'Send report once', row: 6, fields: { enabled: false, user_paused: true, parked_after_run: true, cron_expr: null, last_status: 'error', consecutive_failures: 1, last_run_ts: s - 2 * HOUR_S, next_run_ts: null } },
    { id: 'job-never', name: 'Disabled idea', row: 7, fields: { never_runs: true, last_status: null, last_run_ts: null, next_run_ts: null } },
    { id: 'job-watch', name: 'Morning briefing', row: 8, fields: { last_run_ts: s - 6 * HOUR_S, next_run_ts: s + 18 * HOUR_S } },
    { id: 'job-fresh', name: 'New watcher', row: 9, fields: { last_status: null, last_run_ts: null, next_run_ts: s + HOUR_S } },
    { id: 'job-unknown', name: 'Mystery job', row: 10, fields: { last_run_ts: s - HOUR_S, next_run_ts: null } },
    { id: 'job-old-1', name: 'Old failure one', row: 6, fields: { enabled: false, user_paused: true, parked_after_run: true, cron_expr: null, last_status: 'error', consecutive_failures: 1, last_run_ts: s - 6 * DAY_S, next_run_ts: null } },
    { id: 'job-old-2', name: 'Old failure two', row: 6, fields: { enabled: false, user_paused: true, parked_after_run: true, cron_expr: null, last_status: 'error', consecutive_failures: 1, last_run_ts: s - 9 * DAY_S, next_run_ts: null } },
    {
      id: 'job-secret',
      name: 'Quiet watcher',
      row: 8,
      fields: { last_run_ts: s - HOUR_S, next_run_ts: s + HOUR_S, message: SECRET_FIXTURE_TEXT, last_error: SECRET_FIXTURE_TEXT, prompt: SECRET_FIXTURE_TEXT, command: SECRET_FIXTURE_TEXT, result: SECRET_FIXTURE_TEXT, app: null },
    },
  ];
  return specs.map(({ id, name, fields }) => ({ ...base, id, name, ...fields }));
}

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** `GET /api/crons`, or null for any other path. `refused` answers 403 the way a missing grant does. */
export function scheduleResponse(pathname: string, method: 'GET' | 'POST'): Promise<Response> | null {
  if (pathname !== SCHEDULE_PATH) return null;
  const scenario = activeScenario();
  if (method !== 'GET' || scenario === 'refused') return Promise.resolve(json({ error: 'forbidden' }, 403));
  if (scenario === 'broken') return Promise.resolve(json({ jobs: [{ id: 'job-broken', name: 7, enabled: 'yes', last_status: 'weird' }, { name: 'no id' }, 'junk'] }));
  return Promise.resolve(json({ jobs: scenario === 'empty' ? [] : scheduleJobs() }));
}
