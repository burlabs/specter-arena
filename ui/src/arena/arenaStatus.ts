import type { RosterCollectorV1 } from '../contracts/types';
import { collectorWords } from '../observatory/copy';
import { STATUS } from './copy';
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
  severity: 'alert' | 'notice';
  text: string;
}

export interface ArenaStatusInput {
  /** The live collector, or null when there is none to report on (a recorded period). */
  collector: RosterCollectorV1 | null;
  rosterComplete: boolean;
  coverage: { gaps: number; unknownBots: number };
  workFailure: ArenaWorkFailure | null;
  /** A snapshot is kept and the latest poll failed. */
  workStale: boolean;
  overflow: { enemies: number; truncated: boolean };
  xpStatus: XpReading;
  specterStatus: 'loading' | 'ready' | 'failed';
}

/**
 * Every state the Arena must keep in front of the owner even when its details are folded away. Pure and total: each
 * input maps to the same items every time. A reading that is still loading is transient and is not listed; one that
 * failed is.
 */
export function criticalStatesOf(input: ArenaStatusInput): readonly ArenaStatusItem[] {
  const alerts: ArenaStatusItem[] = [];
  const notices: ArenaStatusItem[] = [];
  const { collector } = input;
  if (collector !== null && collector.state === 'paused') {
    alerts.push({ code: 'collector-paused', severity: 'alert', text: STATUS.collectorPaused });
  } else if (collector !== null && collector.state !== 'running') {
    alerts.push({ code: 'collector-down', severity: 'alert', text: collectorWords(collector.state, collector.reasonCode) });
  }
  if (input.workStale) alerts.push({ code: 'stale-data', severity: 'alert', text: STATUS.staleData });
  if (input.workFailure === 'forbidden') alerts.push({ code: 'read-forbidden', severity: 'alert', text: STATUS.readForbidden });
  if (input.coverage.gaps > 0) notices.push({ code: 'coverage-gap', severity: 'notice', text: STATUS.coverageGap(input.coverage.gaps) });
  if (input.coverage.unknownBots > 0) notices.push({ code: 'coverage-unknown', severity: 'notice', text: STATUS.coverageUnknown(input.coverage.unknownBots) });
  if (!input.rosterComplete) notices.push({ code: 'roster-partial', severity: 'notice', text: STATUS.rosterPartial });
  if (input.overflow.truncated) notices.push({ code: 'tasks-truncated', severity: 'notice', text: STATUS.tasksTruncated });
  if (input.overflow.enemies > 0) notices.push({ code: 'tasks-not-drawn', severity: 'notice', text: STATUS.tasksNotDrawn(input.overflow.enemies) });
  if (input.xpStatus === 'failed') notices.push({ code: 'xp-unavailable', severity: 'notice', text: STATUS.xpUnavailable });
  if (input.specterStatus === 'failed') notices.push({ code: 'specters-unavailable', severity: 'notice', text: STATUS.spectersUnavailable });
  return [...alerts, ...notices];
}
