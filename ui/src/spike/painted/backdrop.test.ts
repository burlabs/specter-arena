// SPECTER-SPIKE-ONLY
import { describe, expect, it } from 'vitest';
import { backdropShift, fogNoise, motionTime, wantsReducedMotion } from './backdrop.ts';

describe('motionTime', () => {
  it('freezes every animated layer under reduced motion', () => {
    expect(motionTime(5000, true)).toBe(0);
    expect(motionTime(5000, false)).toBe(5);
  });
});

describe('backdropShift', () => {
  it('drops the plane and moves it back so it still lines up head-on', () => {
    const s = backdropShift(100);
    expect(s.y).toBe(-100);
    expect(s.z).toBeLessThan(0);
    expect(backdropShift(0)).toEqual({ y: -0, z: -0 });
  });
});

describe('fogNoise', () => {
  it('is deterministic per seed, varied, and in range', () => {
    const a = fogNoise(32, 1);
    const b = fogNoise(32, 1);
    const c = fogNoise(32, 2);
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
    expect(new Set(a).size).toBeGreaterThan(20);
    expect(a.length).toBe(32 * 32);
  });
});

describe('wantsReducedMotion', () => {
  it('is on for the OS preference or ?motion=off, and off otherwise', () => {
    expect(wantsReducedMotion('', true)).toBe(true);
    expect(wantsReducedMotion('?motion=off', false)).toBe(true);
    expect(wantsReducedMotion('?motion=on', false)).toBe(false);
    expect(wantsReducedMotion('', false)).toBe(false);
  });
  it('stops the waterfall and fog clock: every frame of a reduced-motion run has t = 0', () => {
    const reduced = wantsReducedMotion('', true);
    for (const ms of [0, 1000, 60000]) expect(motionTime(ms, reduced)).toBe(0);
  });
});
