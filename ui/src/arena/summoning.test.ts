// @vitest-environment node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { seedOf } from './exchangePlanner';
import { SUMMON, frameAt, planSummons, summonDelayMs } from './summoning';

const manifest = JSON.parse(readFileSync(fileURLToPath(new URL('../../../docs/art/abyssal-summoning-manifest.json', import.meta.url)), 'utf8')) as {
  asset: string;
  frameCount: number;
  frameDurationMs: number;
  durationMs: number;
  materializeAtMs: number;
  revealDurationMs: number;
  groundAnchor: { x: number; y: number };
  suggestedEntryStaggerMs: number;
  suggestedMaxConcurrentEffects: number;
};

const idsOf = (count: number): string[] => Array.from({ length: count }, (_, index) => `bnd_${String(index + 1).padStart(24, '0')}`);
const runningAt = (slots: readonly { startMs: number; endMs: number }[], time: number): number => slots.filter((slot) => slot.startMs <= time && time < slot.endMs).length;

describe('SUMMON', () => {
  it('equals the manifest copy field by field', () => {
    expect(`${SUMMON.key}.png`).toBe(manifest.asset);
    expect(SUMMON.frameCount).toBe(manifest.frameCount);
    expect(SUMMON.frameMs).toBe(manifest.frameDurationMs);
    expect(SUMMON.durationMs).toBe(manifest.durationMs);
    expect(SUMMON.frameCount * SUMMON.frameMs).toBe(SUMMON.durationMs);
    expect(SUMMON.materializeAtMs).toBe(manifest.materializeAtMs);
    expect(SUMMON.revealMs).toBe(manifest.revealDurationMs);
    expect(SUMMON.anchor).toEqual(manifest.groundAnchor);
    expect(SUMMON.staggerMinMs).toBe(manifest.suggestedEntryStaggerMs);
    expect(SUMMON.maxConcurrent).toBe(manifest.suggestedMaxConcurrentEffects);
  });

  it('draws gaps of 90 to 150 ms', () => {
    expect(SUMMON.staggerMinMs).toBe(90);
    expect(SUMMON.staggerMinMs + SUMMON.staggerSpanMs - 1).toBe(150);
  });
});

describe('planSummons', () => {
  it('plans nothing for no Specters and starts a single Specter at once', () => {
    expect(planSummons([], 1000)).toEqual({ slots: [], instant: [] });
    expect(planSummons(['a'], 1000)).toEqual({ slots: [{ bindingId: 'a', startMs: 1000, endMs: 2280 }], instant: [] });
  });

  it('staggers four Specters by 90 to 150 ms each, in sorted id order', () => {
    const { slots, instant } = planSummons(idsOf(4).reverse(), 0);
    expect(instant).toEqual([]);
    expect(slots.map((slot) => slot.bindingId)).toEqual(idsOf(4));
    for (const [index, slot] of slots.entries()) {
      if (index === 0) continue;
      const gap = slot.startMs - (slots[index - 1]?.startMs ?? 0);
      expect(gap).toBe(90 + (seedOf(slot.bindingId) % 61));
      expect(gap).toBeGreaterThanOrEqual(90);
      expect(gap).toBeLessThanOrEqual(150);
    }
  });

  it('holds the fifth Specter until one of the four has ended, plus a guard for render clock drift', () => {
    const { slots } = planSummons(idsOf(5), 0);
    const [first, , , , fifth] = slots;
    expect(fifth?.startMs).toBe((first?.endMs ?? 0) + SUMMON.holdGuardMs);
  });

  it('is deterministic for the same ids and does not depend on their order', () => {
    expect(planSummons(idsOf(11), 5000)).toEqual(planSummons(idsOf(11).reverse(), 5000));
    expect(planSummons(idsOf(11), 5000)).toEqual(planSummons(idsOf(11), 5000));
  });

  it('counts a repeated id once', () => {
    expect(planSummons(['a', 'a', 'b'], 0).slots).toHaveLength(2);
  });

  it('sends a Specter that would start later than 2,900 ms to instant', () => {
    const { slots, instant } = planSummons(idsOf(40), 0);
    expect(slots.every((slot) => slot.startMs <= SUMMON.maxStartOffsetMs)).toBe(true);
    expect(slots.length + instant.length).toBe(40);
    expect(instant.length).toBeGreaterThan(0);
  });

  it('never runs more than 4 at any millisecond and never starts after 2,900 ms, for 1 to 40 Specters', () => {
    for (let count = 1; count <= 40; count += 1) {
      const { slots } = planSummons(idsOf(count), 0);
      const last = Math.max(...slots.map((slot) => slot.endMs));
      for (let time = 0; time <= last; time += 1) expect(runningAt(slots, time), `${count} Specters at ${time} ms`).toBeLessThanOrEqual(SUMMON.maxConcurrent);
      expect(Math.max(...slots.map((slot) => slot.startMs))).toBeLessThanOrEqual(SUMMON.maxStartOffsetMs);
    }
  });

  it('plans 11 Specters in waves of at most four and prints the starts and ends', () => {
    const { slots, instant } = planSummons(idsOf(11), 0);
    const table = slots.map((slot) => `${slot.bindingId.slice(-2)} start ${slot.startMs} end ${slot.endMs}`);
    console.log(`planSummons, 11 Specters, now = 0:\n${table.join('\n')}\ninstant: ${instant.length}; max running: ${Math.max(...Array.from({ length: 4200 }, (_, time) => runningAt(slots, time)))}`);
    expect(instant).toEqual([]);
    expect(slots).toHaveLength(11);
    expect(Math.max(...slots.map((slot) => slot.startMs))).toBeLessThan(SUMMON.maxStartOffsetMs);
    expect(Math.max(...Array.from({ length: 4200 }, (_, time) => runningAt(slots, time)))).toBe(4);
  });
});

describe('frameAt and summonDelayMs', () => {
  it('picks a frame every 80 ms and none outside the 1,280 ms window', () => {
    expect(frameAt(0)).toBe(0);
    expect(frameAt(79)).toBe(0);
    expect(frameAt(80)).toBe(1);
    expect(frameAt(1279)).toBe(15);
    expect(frameAt(1280)).toBeNull();
    expect(frameAt(-1)).toBeNull();
  });

  it('is negative once the slot has started', () => {
    const slot = { bindingId: 'a', startMs: 1000, endMs: 2280 };
    expect(summonDelayMs(slot, 400)).toBe(600);
    expect(summonDelayMs(slot, 1500)).toBe(-500);
  });
});

describe('the summoning source', () => {
  it('starts no timer and makes no fetch call', () => {
    for (const file of ['summoning.ts', 'summoningStrip.ts', 'SummoningEffect.tsx', 'SummonKeyDefs.tsx', 'useSummonDelay.ts', 'useSummoning.ts']) {
      const text = readFileSync(fileURLToPath(new URL(`./${file}`, import.meta.url)), 'utf8');
      expect(text, file).not.toMatch(/setTimeout|setInterval|requestAnimationFrame|\bfetch\(|addEventListener/);
    }
  });
});
