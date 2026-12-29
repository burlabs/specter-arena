import { describe, expect, it } from 'vitest';
import { awayCountsOf } from './awayCounts';
import { MIN, T0, covered, notCollected, notCredited, recapOf, rosterOf, runOf } from './recapTestData';

const [a, b, c, d] = rosterOf(4) as [ReturnType<typeof rosterOf>[number], ReturnType<typeof rosterOf>[number], ReturnType<typeof rosterOf>[number], ReturnType<typeof rosterOf>[number]];
const names = new Map([a, b, c, d].map((bot) => [bot.bindingId, bot.displayName ?? bot.bindingId]));

describe('awayCountsOf', () => {
  it('FP-66-AC06 counts a run that ended after the start and no later than the end, and not one on either edge outside', () => {
    const recap = recapOf([runOf(1, a, -30, 0), runOf(2, a, -10, 1), runOf(3, a, 5, 60), runOf(4, a, 5, 61)], 60, undefined, 0);
    // run 1 ended exactly at fromMs (before), run 4 ends after toMs but is clipped by the backend: it still reads as ended at 61 > toMs
    const counts = awayCountsOf(recap, names);
    expect(counts.ended).toBe(2);
    expect(counts.fromMs).toBe(T0);
    expect(counts.toMs).toBe(T0 + 60 * MIN);
  });

  it('splits ended runs into Cleanly and Otherwise, and counts open runs as Still going', () => {
    const recap = recapOf([runOf(1, a, 0, 10), runOf(2, a, 0, 20), runOf(3, b, 5, 30, notCredited), runOf(4, c, 5, null)], 60);
    expect(awayCountsOf(recap, names)).toMatchObject({ ended: 3, cleanly: 2, otherwise: 1, stillGoing: 1, truncated: false });
  });

  it('FP-66-AC09 sums every not-collected span and none of the covered ones', () => {
    const recap = recapOf([runOf(1, a, 0, 10)], 60, [covered(0, 20), notCollected(20, 32), covered(32, 50), notCollected(50, 60, 'collector-gap')]);
    expect(awayCountsOf(recap, names).notCollectedMs).toBe(22 * MIN);
  });

  it('FP-66-AC08 passes truncated through', () => {
    expect(awayCountsOf({ ...recapOf([runOf(1, a, 0, 10)], 60), truncated: true, omittedCount: 3 }, names).truncated).toBe(true);
  });

  it('FP-66-AC10 lists at most three Bots, most runs first, ties by name, and keeps a Bot off the roster in the totals only', () => {
    const recap = recapOf([runOf(1, c, 0, 5), runOf(2, c, 0, 6), runOf(3, b, 0, 7), runOf(4, a, 0, 8), runOf(5, d, 0, 9), runOf(6, d, 0, 10), runOf(7, d, 0, 11)], 60);
    const counts = awayCountsOf(recap, names);
    expect(counts.busiest.map((row) => [row.botName, row.ended])).toEqual([
      ['Bot 4', 3],
      ['Bot 3', 2],
      ['Bot 1', 1],
    ]);
    const without = new Map([...names].filter(([id]) => id !== d.bindingId));
    const counts2 = awayCountsOf(recap, without);
    expect(counts2.ended).toBe(7);
    expect(counts2.busiest.map((row) => row.botName)).toEqual(['Bot 3', 'Bot 1', 'Bot 2']);
  });

  it('gives per-Bot Cleanly and Otherwise', () => {
    const recap = recapOf([runOf(1, a, 0, 5), runOf(2, a, 0, 6, notCredited)], 60);
    expect(awayCountsOf(recap, names).busiest).toEqual([{ bindingId: a.bindingId, botName: 'Bot 1', ended: 2, cleanly: 1, otherwise: 1 }]);
  });

  it('is all zero for a recap with no tasks', () => {
    expect(awayCountsOf(recapOf([], 60), names)).toMatchObject({ ended: 0, cleanly: 0, otherwise: 0, stillGoing: 0, busiest: [], notCollectedMs: 0 });
  });
});
