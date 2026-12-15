import { describe, expect, it } from 'vitest';
import { criticalStatesOf } from './arenaStatus';
import type { ArenaStatusInput } from './arenaStatus';

const calm: ArenaStatusInput = {
  collector: { state: 'running', reasonCode: null, sinceMs: 1 },
  rosterComplete: true,
  coverage: { gaps: 0, unknownBots: 0 },
  workFailure: null,
  workStale: false,
  overflow: { enemies: 0, truncated: false },
  xpStatus: 'ready',
  specterStatus: 'ready',
};
const codes = (input: Partial<ArenaStatusInput>) => criticalStatesOf({ ...calm, ...input }).map((item) => item.code);

describe('criticalStatesOf', () => {
  it('lists nothing when every source reports', () => {
    expect(criticalStatesOf(calm)).toEqual([]);
  });

  it('is calm for a recorded period, which has no live collector', () => {
    expect(codes({ collector: null })).toEqual([]);
  });

  it('flags a paused collector as an alert', () => {
    const [item] = criticalStatesOf({ ...calm, collector: { state: 'paused', reasonCode: null, sinceMs: 1 } });
    expect(item).toMatchObject({ code: 'collector-paused', severity: 'alert' });
  });

  it.each(['starting', 'reconnecting', 'stopped', 'unavailable', 'something-new'])('flags a %s collector with its own words, and carries the reason', (state) => {
    const [item] = criticalStatesOf({ ...calm, collector: { state, reasonCode: 'auth-stopped', sinceMs: 1 } });
    expect(item).toMatchObject({ code: 'collector-down', severity: 'alert' });
    expect(item?.text).toContain("Crew stopped accepting the collector's access");
  });

  it('flags every other input on its own', () => {
    expect(codes({ workStale: true })).toEqual(['stale-data']);
    expect(codes({ workFailure: 'forbidden' })).toEqual(['read-forbidden']);
    expect(codes({ workFailure: 'offline' })).toEqual([]);
    expect(codes({ coverage: { gaps: 2, unknownBots: 0 } })).toEqual(['coverage-gap']);
    expect(codes({ coverage: { gaps: 0, unknownBots: 1 } })).toEqual(['coverage-unknown']);
    expect(codes({ rosterComplete: false })).toEqual(['roster-partial']);
    expect(codes({ overflow: { enemies: 0, truncated: true } })).toEqual(['tasks-truncated']);
    expect(codes({ overflow: { enemies: 3, truncated: false } })).toEqual(['tasks-not-drawn']);
    expect(codes({ xpStatus: 'failed' })).toEqual(['xp-unavailable']);
    expect(codes({ specterStatus: 'failed' })).toEqual(['specters-unavailable']);
  });

  it('does not treat a loading XP or Specter reading as critical', () => {
    expect(codes({ xpStatus: 'loading', specterStatus: 'loading' })).toEqual([]);
  });

  it('puts alerts before notices, then keeps a fixed order', () => {
    const items = criticalStatesOf({
      collector: { state: 'paused', reasonCode: null, sinceMs: 1 },
      rosterComplete: false,
      coverage: { gaps: 1, unknownBots: 1 },
      workFailure: 'forbidden',
      workStale: true,
      overflow: { enemies: 2, truncated: true },
      xpStatus: 'failed',
      specterStatus: 'failed',
    });
    expect(items.map((item) => item.code)).toEqual([
      'collector-paused',
      'stale-data',
      'read-forbidden',
      'coverage-gap',
      'coverage-unknown',
      'roster-partial',
      'tasks-truncated',
      'tasks-not-drawn',
      'xp-unavailable',
      'specters-unavailable',
    ]);
    const severities = items.map((item) => item.severity);
    expect(severities.indexOf('notice')).toBeGreaterThan(severities.lastIndexOf('alert'));
  });

  it('is total and deterministic: the same input gives the same items, and every item has text', () => {
    const input: ArenaStatusInput = { ...calm, workStale: true, coverage: { gaps: 1, unknownBots: 2 } };
    expect(criticalStatesOf(input)).toEqual(criticalStatesOf({ ...input }));
    for (const item of criticalStatesOf(input)) expect(item.text.length).toBeGreaterThan(0);
  });

  it('says singular and plural counts', () => {
    expect(criticalStatesOf({ ...calm, coverage: { gaps: 1, unknownBots: 1 } }).map((item) => item.text)).toEqual(['1 bot has a collection gap', '1 bot is unknown']);
    expect(criticalStatesOf({ ...calm, coverage: { gaps: 3, unknownBots: 2 }, overflow: { enemies: 1, truncated: false } }).map((item) => item.text)).toEqual([
      '3 bots have a collection gap',
      '2 bots are unknown',
      '1 task is not drawn',
    ]);
  });
});
