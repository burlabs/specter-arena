import type { Patrol } from './schedule';
import type { PatrolStatus } from './status';

export const STATUS_NAME: Readonly<Record<PatrolStatus, string>> = {
  'on-watch': 'On watch',
  running: 'Running',
  resting: 'Resting',
  held: 'Held',
  down: 'Down',
  lost: 'Lost',
  done: 'Done',
  unknown: 'Unknown',
};

export const PATROLS = {
  title: 'Night patrols',
  now: 'Patrols now',
  noTrouble: 'no trouble',
  jobs: (count: number): string => `${count} ${count === 1 ? 'job' : 'jobs'}`,
  lead: 'Each scheduled Crew job stands on the map. The board lists trouble first. Select one to open the schedule.',
  loading: 'Reading the schedule…',
  unavailable: 'The schedule is not available. Crew did not allow this app to read it, so patrols are not shown. The rest of the Arena is unaffected.',
  failed: 'The schedule could not be read just now. Patrols will appear when it can.',
  empty: 'Crew lists no scheduled jobs.',
  checkIns: 'Bot check-ins are not shown here.',
  open: 'Opens the schedule in Crew.',
  notDrawn: (count: number): string => `${count} ${count === 1 ? 'patrol is' : 'patrols are'} not drawn on the map.`,
  oldFailures: (count: number): string => `${count} older one-time ${count === 1 ? 'job' : 'jobs'} failed more than a day ago.`,
} as const;

const dateOf = (ms: number): string => new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const stampOf = (ms: number): string => `${dateOf(ms)}, ${new Date(ms).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`;

/** The one line a tile or a list row carries under the job name. */
export function lineOf(patrol: Patrol, status: PatrolStatus): string {
  switch (status) {
    case 'running':
      return 'Running now';
    case 'resting':
      return patrol.neverRuns === true ? 'No run set' : 'Paused by you';
    case 'done':
      return `Ran once${patrol.lastRunMs === null ? '' : `, ${dateOf(patrol.lastRunMs)}`}`;
    case 'lost':
      return `Stopped by Crew after ${patrol.consecutiveFailures ?? 0} failures`;
    case 'held':
      return patrol.usageLimitHeld === true ? 'Usage limit reached' : 'Needs a sign-in';
    case 'down':
      if (patrol.oneTime === true) return patrol.lastRunMs === null ? 'Failed' : `Failed on ${dateOf(patrol.lastRunMs)}`;
      return `Failed ${patrol.consecutiveFailures ?? 1} ${patrol.consecutiveFailures === 1 || patrol.consecutiveFailures === null ? 'time' : 'times'} in a row`;
    case 'on-watch':
      return `${patrol.lastRunMs === null ? 'Not run yet' : `Last run ${stampOf(patrol.lastRunMs)}`}, next ${patrol.nextRunMs === null ? 'not known' : stampOf(patrol.nextRunMs)}`;
    default:
      return 'Next run not known';
  }
}

export const nameOf = (patrol: Patrol): string => patrol.name ?? 'Unnamed job';
