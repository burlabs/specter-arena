import type { RosterCollectorV1 } from '../contracts/types';
import { collectorWords } from '../observatory/copy';
import { STATUS } from './copy';
import type { SpecterReading } from './ArenaRail';
import type { XpReading } from './sceneModel';
import type { ArenaWorkFailure } from './useArenaWork';

export type ArenaStatusCode =
  | 'collector-paused'
  | 'collector-down'
  | 'stale-data'
  | 'read-forbidden'
  | 'coverage-gap'
  | 'coverage-unknown'
  | 'roster-partial'
  | 'tasks-truncated'
  | 'tasks-not-drawn'
  | 'xp-unavailable'
  | 'specters-unavailable';

export interface ArenaStatusItem {
  code: ArenaStatusCode;
  /** `alert` states mean the data may be old or missing; `notice` states mean it is partial. */
  severity: 'alert' | 'notice';
  text: string;
}

export interface ArenaStatusInput {
  /** `null` for a recorded period, where the live collector says nothing about the data on screen. */
  collector: RosterCollectorV1 | null;
  rosterComplete: boolean;
  coverage: { gaps: number; unknownBots: number };
  workFailure: ArenaWorkFailure | null;
  /** A snapshot is kept but the latest poll failed. */
  workStale: boolean;
  overflow: { enemies: number; truncated: boolean };
  xpStatus: XpReading;
  specterStatus: SpecterReading;
}

const alert = (code: ArenaStatusCode, text: string): ArenaStatusItem => ({ code, severity: 'alert', text });
const notice = (code: ArenaStatusCode, text: string): ArenaStatusItem => ({ code, severity: 'notice', text });

/**
 * Everything the Arena must keep visible in its default view. Pure and total: any input yields a list, and a state this
 * function does not recognise as running is reported rather than dropped. A loading XP or Specter read is transient and
 * not listed; a failed one is. Alerts come first, then notices, each group in a fixed order.
 */
export function criticalStatesOf(input: ArenaStatusInput): readonly ArenaStatusItem[] {
  const alerts: ArenaStatusItem[] = [];
  const notices: ArenaStatusItem[] = [];
  const { collector } = input;
  if (collector !== null && collector.state === 'paused') alerts.push(alert('collector-paused', STATUS.collectorPaused));
  else if (collector !== null && collector.state !== 'running') alerts.push(alert('collector-down', collectorWords(collector.state, collector.reasonCode)));
  if (input.workStale) alerts.push(alert('stale-data', STATUS.staleData));
  if (input.workFailure === 'forbidden') alerts.push(alert('read-forbidden', STATUS.readForbidden));
  if (input.coverage.gaps > 0) notices.push(notice('coverage-gap', STATUS.coverageGap(input.coverage.gaps)));
  if (input.coverage.unknownBots > 0) notices.push(notice('coverage-unknown', STATUS.coverageUnknown(input.coverage.unknownBots)));
  if (!input.rosterComplete) notices.push(notice('roster-partial', STATUS.rosterPartial));
  if (input.overflow.truncated) notices.push(notice('tasks-truncated', STATUS.tasksTruncated));
  if (input.overflow.enemies > 0) notices.push(notice('tasks-not-drawn', STATUS.tasksNotDrawn(input.overflow.enemies)));
  if (input.xpStatus === 'failed') notices.push(notice('xp-unavailable', STATUS.xpUnavailable));
  if (input.specterStatus === 'failed') notices.push(notice('specters-unavailable', STATUS.specterUnavailable));
  return [...alerts, ...notices];
}
