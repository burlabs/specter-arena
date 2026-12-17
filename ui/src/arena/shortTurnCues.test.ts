import { describe, expect, it } from 'vitest';
import type { XpSummaryV1 } from '../contracts/types';
import { groupXpCues } from './PresentationCueLayer';
import { MAX_SHORT_TURNS_PER_STEP, SHORT_TURN_XP, nextShortTurnCredits, shortTurnCuesOf } from './shortTurnCues';
import type { ShortTurnContext, XpReadingSnapshot } from './shortTurnCues';

const summary = (bindingId: string, totalXp: number, creditedTaskCount: number | undefined): XpSummaryV1 =>
  ({ contractVersion: 2, bindingId, totalXp, level: 1, levelTableVersion: 'levels-1', levelFloorXp: 0, nextLevelXp: 100, acceptedWorkCount: 0, policyVersion: 'xp-policy-3', ...(creditedTaskCount === undefined ? {} : { creditedTaskCount }) }) as XpSummaryV1;

const reading = (rows: [string, number, number | undefined][], complete = true): XpReadingSnapshot => ({ summaries: new Map(rows.map(([id, xp, count]) => [id, summary(id, xp, count)])), complete });
const live: ShortTurnContext = { visibleSincePrev: true, gapMs: 15_000, pollMs: 15_000 };

describe('nextShortTurnCredits', () => {
  it('names the recipient binding and the credit ordinal when one short turn lands', () => {
    expect(nextShortTurnCredits(reading([['bot_a', 100, 4]]), reading([['bot_a', 103, 5]]), live)).toEqual([{ bindingId: 'bot_a', ordinals: [5] }]);
  });

  it('gives each of several short turns in one step its own ordinal', () => {
    expect(nextShortTurnCredits(reading([['bot_a', 100, 4]]), reading([['bot_a', 109, 7]]), live)).toEqual([{ bindingId: 'bot_a', ordinals: [5, 6, 7] }]);
  });

  it('keeps two Bots apart, in binding order', () => {
    const credits = nextShortTurnCredits(
      reading([['bot_b', 10, 1], ['bot_a', 3, 1]]),
      reading([['bot_b', 13, 2], ['bot_a', 6, 2]]),
      live,
    );
    expect(credits.map((credit) => credit.bindingId)).toEqual(['bot_a', 'bot_b']);
  });

  it('cues the first credit a bot ever earns when the earlier reading was complete and had no entry for it', () => {
    expect(nextShortTurnCredits(reading([]), reading([['bot_a', 3, 1]]), live)).toEqual([{ bindingId: 'bot_a', ordinals: [1] }]);
  });

  it('draws nothing for a bot missing from an incomplete earlier reading', () => {
    expect(nextShortTurnCredits(reading([], false), reading([['bot_a', 3, 1]]), live)).toEqual([]);
  });

  it('draws nothing on the first reading', () => {
    expect(nextShortTurnCredits(null, reading([['bot_a', 3, 1]]), live)).toEqual([]);
  });

  it('draws nothing after a hidden tab or a gap over two poll intervals', () => {
    const before = reading([['bot_a', 100, 4]]);
    const after = reading([['bot_a', 103, 5]]);
    expect(nextShortTurnCredits(before, after, { ...live, visibleSincePrev: false })).toEqual([]);
    expect(nextShortTurnCredits(before, after, { ...live, gapMs: 30_001 })).toEqual([]);
    expect(nextShortTurnCredits(before, after, { ...live, gapMs: 30_000 })).toHaveLength(1);
  });

  it('draws nothing when nothing changed, so a repeated poll cues once', () => {
    const before = reading([['bot_a', 100, 4]]);
    expect(nextShortTurnCredits(before, reading([['bot_a', 100, 4]]), live)).toEqual([]);
  });

  it.each([
    ['a long task credited alongside (13 XP)', 116, 5],
    ['a correction (XP fell)', 97, 5],
    ['XP with no credited task', 103, 4],
    ['a credited task worth another amount', 105, 5],
    ['the count falling', 100, 3],
    ['a fractional XP', 102.5, 5],
    ['a step above the hourly cap', 100 + 3 * (MAX_SHORT_TURNS_PER_STEP + 1), 4 + MAX_SHORT_TURNS_PER_STEP + 1],
  ])('draws nothing for %s', (_label, xp, count) => {
    expect(nextShortTurnCredits(reading([['bot_a', 100, 4]]), reading([['bot_a', xp, count]]), live)).toEqual([]);
  });

  it('draws nothing for a summary without a credited-task count, before or after', () => {
    expect(nextShortTurnCredits(reading([['bot_a', 100, 4]]), reading([['bot_a', 103, undefined]]), live)).toEqual([]);
    expect(nextShortTurnCredits(reading([['bot_a', 100, undefined]]), reading([['bot_a', 103, 5]]), live)).toEqual([]);
  });

  it('does not mutate frozen readings', () => {
    const before = reading([['bot_a', 100, 4]]);
    const after = reading([['bot_a', 103, 5]]);
    Object.freeze(before.summaries.get('bot_a'));
    Object.freeze(after.summaries.get('bot_a'));
    Object.freeze(before);
    Object.freeze(after);
    expect(() => nextShortTurnCredits(before, after, live)).not.toThrow();
    expect(before.summaries.get('bot_a')?.totalXp).toBe(100);
    expect(after.summaries.get('bot_a')?.totalXp).toBe(103);
  });
});

describe('shortTurnCuesOf', () => {
  it('makes one cue per credit with the recorded 3 XP and an id of its own', () => {
    const cues = shortTurnCuesOf([{ bindingId: 'bot_a', ordinals: [5, 6] }], 1_800);
    expect(cues.map((cue) => [cue.id, cue.bindingId, cue.committedXp, cue.durationMs])).toEqual([
      ['short-turn:bot_a:5', 'bot_a', SHORT_TURN_XP, 1_800],
      ['short-turn:bot_a:6', 'bot_a', SHORT_TURN_XP, 1_800],
    ]);
  });

  it('sums to +6 for two credits to one recipient through groupXpCues, and keeps recipients apart', () => {
    const cues = shortTurnCuesOf([{ bindingId: 'bot_a', ordinals: [5, 6] }, { bindingId: 'bot_b', ordinals: [1] }], 1_800);
    expect(groupXpCues(cues).map((group) => [group.bindingId, group.amount])).toEqual([['bot_a', 6], ['bot_b', 3]]);
  });
});
