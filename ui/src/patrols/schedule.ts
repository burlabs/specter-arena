/** One scheduled Crew job, reduced to the fields the board reads (FP-67-AC05). Times are epoch milliseconds. */
export interface Patrol {
  id: string;
  name: string | null;
  enabled: boolean | null;
  userPaused: boolean | null;
  parkedAfterRun: boolean | null;
  lastStatus: 'ok' | 'error' | null;
  lastRunMs: number | null;
  nextRunMs: number | null;
  isRunning: boolean | null;
  neverRuns: boolean | null;
  usageLimitHeld: boolean | null;
  /** Missing on Crew editions without a host sign-in; read as false. */
  hostSignInHeld: boolean | null;
  consecutiveFailures: number | null;
  /** Both `cron_expr` and `every_secs` null. Null when neither key said anything usable. */
  oneTime: boolean | null;
}

const bool = (value: unknown): boolean | null => (typeof value === 'boolean' ? value : null);
const text = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null);
const count = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null);
/** Crew's `*_ts` fields are epoch seconds. */
const seconds = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value * 1000 : null);

function oneTimeOf(expr: unknown, every: unknown): boolean | null {
  if (expr === null && every === null) return true;
  return typeof expr === 'string' || typeof every === 'number' ? false : null;
}

/**
 * Builds each job field by field, so a prompt, a command, a result or an error in Crew's answer is never copied (FP-67-AC05).
 * A job without an `id` is skipped; a field of the wrong type becomes null, and the job then reads Unknown.
 */
export function parseSchedule(body: unknown): Patrol[] {
  const jobs = typeof body === 'object' && body !== null ? (body as { jobs?: unknown }).jobs : undefined;
  if (!Array.isArray(jobs)) return [];
  const patrols: Patrol[] = [];
  for (const raw of jobs) {
    if (typeof raw !== 'object' || raw === null) continue;
    const job = raw as Record<string, unknown>;
    const id = text(job.id);
    if (id === null) continue;
    const lastStatus = job.last_status === 'ok' || job.last_status === 'error' ? job.last_status : null;
    patrols.push({
      id,
      name: text(job.name),
      enabled: bool(job.enabled),
      userPaused: bool(job.user_paused),
      parkedAfterRun: bool(job.parked_after_run),
      lastStatus,
      lastRunMs: seconds(job.last_run_ts),
      nextRunMs: seconds(job.next_run_ts),
      isRunning: bool(job.is_running),
      neverRuns: bool(job.never_runs),
      usageLimitHeld: bool(job.usage_limit_held),
      hostSignInHeld: job.host_sign_in_held === undefined ? false : bool(job.host_sign_in_held),
      consecutiveFailures: count(job.consecutive_failures),
      oneTime: oneTimeOf(job.cron_expr, job.every_secs),
    });
  }
  return patrols;
}
