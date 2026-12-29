import type { Patrol } from './schedule';
import { statusOf } from './status';
import type { PatrolStatus } from './status';

/** FP-67-AC10: trouble first. */
export const STATUS_ORDER: readonly PatrolStatus[] = ['down', 'lost', 'held', 'running', 'on-watch', 'resting', 'unknown', 'done'];
/** FP-67-AC12: the map draws at most this many patrols. */
export const MAX_MARKS = 12;
/** FP-67-AC11: a one-time job that failed longer ago than this joins the summary line. */
export const OLD_FAILURE_MS = 24 * 3_600_000;

export interface RatedPatrol {
  patrol: Patrol;
  status: PatrolStatus;
}

export interface PatrolLayout {
  /** Board tiles in order, without the collapsed old failures. */
  shown: RatedPatrol[];
  /** One-time failures older than 24 hours, in board order. */
  oldFailures: RatedPatrol[];
  /** The first MAX_MARKS of `shown`, then the old failures never; the rest are listed on the board only. */
  marked: RatedPatrol[];
}

/** Each job with its one status for an answer this old. */
export const rateAll = (patrols: readonly Patrol[], ageMs: number): RatedPatrol[] => patrols.map((patrol) => ({ patrol, status: statusOf(patrol, ageMs) }));

const rank = (status: PatrolStatus): number => STATUS_ORDER.indexOf(status);
const label = (item: RatedPatrol): string => item.patrol.name ?? item.patrol.id;

export function sortRated(items: readonly RatedPatrol[]): RatedPatrol[] {
  return [...items].sort((a, b) => rank(a.status) - rank(b.status) || label(a).localeCompare(label(b)) || (a.patrol.id < b.patrol.id ? -1 : 1));
}

/** A failed one-time job (Down) whose last run is more than 24 hours old. An unknown last run counts as old news. */
export const isOldFailure = (item: RatedPatrol, nowMs: number): boolean =>
  item.status === 'down' && item.patrol.oneTime === true && (item.patrol.lastRunMs === null || nowMs - item.patrol.lastRunMs > OLD_FAILURE_MS);

export function layoutOf(items: readonly RatedPatrol[], nowMs: number): PatrolLayout {
  const sorted = sortRated(items);
  const oldFailures = sorted.filter((item) => isOldFailure(item, nowMs));
  const shown = sorted.filter((item) => !oldFailures.includes(item));
  return { shown, oldFailures, marked: shown.slice(0, MAX_MARKS) };
}
