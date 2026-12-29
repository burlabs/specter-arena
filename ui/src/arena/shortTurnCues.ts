import type { XpSummaryV1 } from '../contracts/types';
import type { PresentationCue } from './PresentationCueLayer';

/** The flat award of a bot turn that ended in under a minute (`xp-policy-3`). No other task earns it: the smallest other award is 10. */
export const SHORT_TURN_XP = 3;

/** The backend allows at most 6 short-turn credits per bot per hour; a larger step is not a short-turn credit and draws nothing. */
export const MAX_SHORT_TURNS_PER_STEP = 6;

/** One reading of the per-bot XP summaries. `complete` is false while loading, after a failure, or after a capped walk: a bot missing from an incomplete reading is unknown, not zero. */
export interface XpReadingSnapshot {
  summaries: ReadonlyMap<string, XpSummaryV1>;
  complete: boolean;
}

export interface ShortTurnContext {
  /** The tab stayed visible from the previous reading to this one. */
  visibleSincePrev: boolean;
  /** Time between the two readings, measured on the browser clock. */
  gapMs: number;
  pollMs: number;
}

export interface ShortTurnCredit {
  bindingId: string;
  /** The `creditedTaskCount` after each credit, one per credit, so every credit has an id of its own. */
  ordinals: readonly number[];
}

const taskCountOf = (summary: XpSummaryV1): number | null => {
  const count = (summary as { creditedTaskCount?: unknown }).creditedTaskCount;
  return typeof count === 'number' && Number.isInteger(count) && count >= 0 ? count : null;
};

const isWhole = (value: number): boolean => Number.isInteger(value) && value >= 0;

/**
 * The short-turn credits recorded between two readings, per recipient bot. A short turn leaves the closed task stream
 * (the Arena asks for it with `shortTurns=exclude`), but the credit still lands in the bot's own summary: one more
 * credited task and exactly 3 XP more per credit. A step of `k` credits and `3k` XP is `k` short turns; any other step
 * (a long task credited too, a correction, a count that did not move) is not told apart and draws nothing, as does the
 * first reading, a hidden tab, a long gap, or a bot whose earlier reading is unknown. Nothing here is computed from a
 * guess: the recipient is the summary's own binding and each credit is the recorded 3 XP.
 */
export function nextShortTurnCredits(prev: XpReadingSnapshot | null, next: XpReadingSnapshot, ctx: ShortTurnContext): ShortTurnCredit[] {
  if (prev === null || !ctx.visibleSincePrev || ctx.gapMs > 2 * ctx.pollMs) return [];
  const credits: ShortTurnCredit[] = [];
  for (const [bindingId, after] of [...next.summaries].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    const before = prev.summaries.get(bindingId);
    if (before === undefined && !prev.complete) continue;
    const countAfter = taskCountOf(after);
    const countBefore = before === undefined ? 0 : taskCountOf(before);
    const xpBefore = before === undefined ? 0 : before.totalXp;
    if (countAfter === null || countBefore === null || !isWhole(after.totalXp) || !isWhole(xpBefore)) continue;
    const credited = countAfter - countBefore;
    if (credited < 1 || credited > MAX_SHORT_TURNS_PER_STEP || after.totalXp - xpBefore !== credited * SHORT_TURN_XP) continue;
    credits.push({ bindingId, ordinals: Array.from({ length: credited }, (_, index) => countBefore + index + 1) });
  }
  return credits;
}

/** One cue per credit, carrying the recorded 3 XP; `groupXpCues` sums a recipient's cues exactly as it does for task credits. */
export const shortTurnCuesOf = (credits: readonly ShortTurnCredit[], durationMs: number): PresentationCue[] =>
  credits.flatMap((credit) =>
    credit.ordinals.map((ordinal): PresentationCue => {
      const id = `short-turn:${credit.bindingId}:${ordinal}`;
      return { id, workId: id, bindingId: credit.bindingId, committedXp: SHORT_TURN_XP, durationMs };
    }),
  );
