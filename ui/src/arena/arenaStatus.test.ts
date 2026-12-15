import { describe, expect, it } from 'vitest';
import { criticalStatesOf } from './arenaStatus';
import type { ArenaStatusInput } from './arenaStatus';

const running = { state: 'running', reasonCode: null, sinceMs: 1 };
const calm: ArenaStatusInput = {
  collector: running,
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
  it('reports nothing when every source is reporting', () => {
    expect(criticalStatesOf(calm)).toEqual([]);
  });

  it('reports a paused collector as an alert with short words', () => {
    const [item] = criticalStatesOf({ ...calm, collector: { ...running, state: 'paused' } });
    expect(item).toEqual({ code: 'collector-paused', severity: 'alert', text: 'Collection paused' });
  });

  it.each(['starting', 'reconnecting', 'stopped', 'unavailable', 'something-new'])('reports collector state %s as down, with the reason words', (state) => {
    const [item] = criticalStatesOf({ ...calm, collector: { state, reasonCode: 'auth-stopped', sinceMs: 1 } });
    expect(item?.code).toBe('collector-down');
    expect(item?.severity).toBe('alert');
    expect(item?.text).toContain("Crew stopped accepting the collector's access");
  });

  it('does not judge the live collector when the view is a recorded period', () => {
    expect(codes({ collector: null })).toEqual([]);
  });

  it('reports every other flag with its own code', () => {
    expect(codes({ workStale: true })).toEqual(['stale-data']);
    expect(codes({ workFailure: 'forbidden' })).toEqual(['read-forbidden']);
    expect(codes({ workFailure: 'offline' })).toEqual([]);
    expect(codes({ coverage: { gaps: 2, unknownBots: 0 } })).toEqual(['coverage-gap']);
    expect(codes({ coverage: { gaps: 0, unknownBots: 3 } })).toEqual(['coverage-unknown']);
    expect(codes({ rosterComplete: false })).toEqual(['roster-partial']);
    expect(codes({ overflow: { enemies: 0, truncated: true } })).toEqual(['tasks-truncated']);
    expect(codes({ overflow: { enemies: 4, truncated: false } })).toEqual(['tasks-not-drawn']);
    expect(codes({ xpStatus: 'failed' })).toEqual(['xp-unavailable']);
    expect(codes({ specterStatus: 'failed' })).toEqual(['specters-unavailable']);
  });

  it('counts in the text and keeps singular and plural right', () => {
    const texts = criticalStatesOf({ ...calm, coverage: { gaps: 1, unknownBots: 2 }, overflow: { enemies: 1, truncated: false } }).map((item) => item.text);
    expect(texts).toEqual(['1 bot has a collection gap', '2 bots are unknown', '1 task not drawn']);
  });

  it('does not treat a loading XP or Specter read as critical', () => {
    expect(codes({ xpStatus: 'loading', specterStatus: 'loading' })).toEqual([]);
  });

  it('puts alerts before notices and keeps a fixed order inside each group', () => {
    const items = criticalStatesOf({
      collector: { ...running, state: 'paused' },
      rosterComplete: false,
      coverage: { gaps: 1, unknownBots: 1 },
      workFailure: 'forbidden',
      workStale: true,
      overflow: { enemies: 1, truncated: true },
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
    expect(items.map((item) => item.severity)).toEqual(['alert', 'alert', 'alert', ...Array(7).fill('notice')]);
  });

  it('is total: every combination of the flags yields a list and never throws', () => {
    for (const state of ['running', 'paused', 'stopped']) {
      for (const stale of [false, true]) {
        for (const failure of [null, 'forbidden', 'unsupported', 'offline', 'unavailable', 'unexpected'] as const) {
          for (const xpStatus of ['ready', 'loading', 'failed'] as const) {
            const items = criticalStatesOf({ ...calm, collector: { ...running, state }, workStale: stale, workFailure: failure, xpStatus });
            expect(Array.isArray(items)).toBe(true);
            expect(items.every((item) => item.text.length > 0)).toBe(true);
          }
        }
      }
    }
  });
});
