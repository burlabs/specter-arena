import { describe, expect, it } from 'vitest';
import { HERO_IDS } from '../contracts/types';
import { HERO_COMBAT } from './heroCombat';
import { ULTIMATE_FRAME_SCALE, ULTIMATE_GESTURE_TAIL_MS, ULTIMATE_TIMING, ultimateImpactMs, ultimateTimingOf, ultimateTotalMs } from './ultimateTiming';

describe('ULTIMATE_TIMING', () => {
  it('has one row per hero', () => {
    expect(Object.keys(ULTIMATE_TIMING).sort()).toEqual([...HERO_IDS].sort());
  });

  it.each(HERO_IDS)('keeps %s within the design bounds', (heroId) => {
    const timing = ULTIMATE_TIMING[heroId];
    expect(ultimateTotalMs(timing)).toBeGreaterThanOrEqual(1_200);
    expect(ultimateTotalMs(timing)).toBeLessThanOrEqual(2_100);
    expect(ultimateImpactMs(timing)).toBeLessThan(1_300);
    expect(timing.launch).toBeGreaterThanOrEqual(120);
    expect(timing.easing).toMatch(/^cubic-bezier\(/);
    expect(ultimateTotalMs(timing)).toBeGreaterThan(HERO_COMBAT[heroId].cast);
  });

  it('adds the phases up to the impact time and the total', () => {
    const vell = ULTIMATE_TIMING.vell;
    expect(ultimateImpactMs(vell)).toBe(950);
    expect(ultimateTotalMs(vell)).toBe(1_600);
    expect(ultimateImpactMs(ULTIMATE_TIMING.bur)).toBe(1_260);
    expect(ultimateTotalMs(ULTIMATE_TIMING.bur)).toBe(2_040);
  });

  it('returns null for a hero id with no row, including inherited object keys', () => {
    expect(ultimateTimingOf('vell')).toBe(ULTIMATE_TIMING.vell);
    expect(ultimateTimingOf('newcomer')).toBeNull();
    expect(ultimateTimingOf('constructor')).toBeNull();
  });

  it('draws the frame three sprites wide and lets the hero settle after the release', () => {
    expect(ULTIMATE_FRAME_SCALE).toBe(3);
    expect(ULTIMATE_GESTURE_TAIL_MS).toBe(160);
  });
});
