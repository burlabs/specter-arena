import { describe, expect, it } from 'vitest';
import { MAX_MARKS, OLD_FAILURE_MS, STATUS_ORDER, layoutOf, sortRated } from './order';
import type { RatedPatrol } from './order';
import type { PatrolStatus } from './status';
import { patrolOf } from './testData';

const NOW = 10 * OLD_FAILURE_MS;
const rated = (id: string, status: PatrolStatus, change = {}): RatedPatrol => ({ patrol: patrolOf({ id, name: id, ...change }), status });

describe('patrol order', () => {
  it('sorts Down, Lost, Held, Running, On watch, Resting, Unknown, Done (FP-67-AC10), then by name', () => {
    expect(STATUS_ORDER).toEqual(['down', 'lost', 'held', 'running', 'on-watch', 'resting', 'unknown', 'done']);
    const items = [...STATUS_ORDER].reverse().map((status) => rated(status, status));
    expect(sortRated(items).map((item) => item.status)).toEqual(STATUS_ORDER);
    expect(sortRated([rated('b', 'down'), rated('a', 'down')]).map((item) => item.patrol.id)).toEqual(['a', 'b']);
  });

  it('collapses one-time failures older than 24 hours and keeps a recent one and a repeating failure (FP-67-AC11)', () => {
    const recent = rated('recent', 'down', { oneTime: true, lastRunMs: NOW - 1000 });
    const old = rated('old', 'down', { oneTime: true, lastRunMs: NOW - OLD_FAILURE_MS - 1 });
    const unknownRun = rated('never-dated', 'down', { oneTime: true, lastRunMs: null });
    const repeating = rated('repeating', 'down', { oneTime: false, lastRunMs: 1 });
    const layout = layoutOf([old, recent, repeating, unknownRun], NOW);
    expect(layout.oldFailures.map((item) => item.patrol.id)).toEqual(['never-dated', 'old']);
    expect(layout.shown.map((item) => item.patrol.id)).toEqual(['recent', 'repeating']);
  });

  it('marks at most 12 on the map, trouble first, and never an old failure (FP-67-AC12)', () => {
    const many = [...Array.from({ length: 14 }, (_, n) => rated(`w${String(n).padStart(2, '0')}`, 'on-watch')), rated('d', 'down'), rated('old', 'down', { oneTime: true, lastRunMs: 1 })];
    const layout = layoutOf(many, NOW);
    expect(layout.marked).toHaveLength(MAX_MARKS);
    expect(layout.marked[0]?.patrol.id).toBe('d');
    expect(layout.marked.some((item) => item.patrol.id === 'old')).toBe(false);
    expect(layout.shown).toHaveLength(15);
  });
});
