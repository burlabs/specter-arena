import { seedOf } from './exchangePlanner';

/**
 * The Abyssal Summoning strip. The numbers are those of `docs/art/abyssal-summoning-manifest.json` (a test compares them) plus the
 * entrance rules: gaps of 90 to 150 ms between starts, at most 4 running at once, and nobody waits longer than `maxStartOffsetMs`.
 */
export const SUMMON = {
  key: 'abyssal-summoning-strip',
  frameCount: 16,
  frameMs: 80,
  durationMs: 1280,
  materializeAtMs: 640,
  revealMs: 160,
  anchor: { x: 0.4986979166666667, y: 0.6119791666666666 },
  staggerMinMs: 90,
  staggerSpanMs: 61,
  maxConcurrent: 4,
  /** A start held for a free place waits this much past the summon it waits on. Each token reads the clock in its own render, so two back-to-back CSS animations can be a few ms apart and would otherwise overlap as a fifth. */
  holdGuardMs: 20,
  maxStartOffsetMs: 2900,
} as const;

/** One Specter's summon on the `Date.now()` clock: it runs from `startMs` up to `endMs`. */
export interface SummonSlot {
  bindingId: string;
  startMs: number;
  endMs: number;
}

export interface SummonPlan {
  slots: SummonSlot[];
  /** Specters that would start later than `maxStartOffsetMs`: they are shown at once, with no effect. */
  instant: string[];
}

const gapOf = (id: string): number => SUMMON.staggerMinMs + (seedOf(id) % SUMMON.staggerSpanMs);

/** The earliest time at or after `atMs` at which fewer than `maxConcurrent` of `slots` are running. */
function firstFreeTime(atMs: number, slots: readonly SummonSlot[]): number {
  let time = atMs;
  for (;;) {
    const running = slots.filter((slot) => slot.startMs <= time && time < slot.endMs);
    if (running.length < SUMMON.maxConcurrent) return time;
    time = Math.min(...running.map((slot) => slot.endMs)) + SUMMON.holdGuardMs;
  }
}

/**
 * One deterministic plan for a set of Specters entering together. Ids are taken in sorted order; the first starts at `nowMs`, each
 * next one starts its own 90 to 150 ms gap after the one before, and a start is pushed back until fewer than four are running.
 */
export function planSummons(ids: readonly string[], nowMs: number): SummonPlan {
  const slots: SummonSlot[] = [];
  const instant: string[] = [];
  let previousStart = nowMs;
  for (const [index, id] of [...new Set(ids)].sort().entries()) {
    const wanted = index === 0 ? nowMs : previousStart + gapOf(id);
    const startMs = firstFreeTime(wanted, slots);
    if (startMs - nowMs > SUMMON.maxStartOffsetMs) {
      instant.push(id);
      continue;
    }
    slots.push({ bindingId: id, startMs, endMs: startMs + SUMMON.durationMs });
    previousStart = startMs;
  }
  return { slots, instant };
}

/** The strip frame to draw `elapsedMs` after a summon started, or null before it starts and after it ends. */
export function frameAt(elapsedMs: number): number | null {
  if (elapsedMs < 0 || elapsedMs >= SUMMON.durationMs) return null;
  return Math.floor(elapsedMs / SUMMON.frameMs);
}

/** The CSS animation delay for a slot: negative once it has started, so a remounted scene continues at the right frame. */
export const summonDelayMs = (slot: SummonSlot, nowMs: number): number => slot.startMs - nowMs;
