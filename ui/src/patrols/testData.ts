import type { Patrol } from './schedule';

/** A healthy repeating job; each test changes what it needs. */
export const patrolOf = (change: Partial<Patrol> = {}): Patrol => ({
  id: 'p1',
  name: 'Patrol',
  enabled: true,
  userPaused: false,
  parkedAfterRun: false,
  lastStatus: 'ok',
  lastRunMs: 1_000,
  nextRunMs: 2_000,
  isRunning: false,
  neverRuns: false,
  usageLimitHeld: false,
  hostSignInHeld: false,
  consecutiveFailures: 0,
  oneTime: false,
  ...change,
});
