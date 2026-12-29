import { describe, expect, it } from 'vitest';
import { REST_POSE, visualPose } from './actorMotion.ts';

describe('visualPose', () => {
  it('is the rest pose while motion is off', () => {
    expect(visualPose('attack', 123, 1800, 2.6, false)).toBe(REST_POSE);
  });

  it('bobs gently and returns to the same pose every idle period', () => {
    const a = visualPose('idle', 450, 1800, 2.6, true);
    const b = visualPose('idle', 450 + 1800, 1800, 2.6, true);
    expect(b.lift).toBeCloseTo(a.lift);
    expect(Math.max(...[0, 300, 600, 900, 1200, 1500].map((t) => visualPose('idle', t, 1800, 2.6, true).lift))).toBeLessThan(2.6 * 0.05);
    expect(Math.abs(a.scaleY - 1)).toBeLessThan(0.02);
  });

  it('stretches on an attack and squashes when struck, in the opposite sense', () => {
    const attack = visualPose('attack', 300, 1800, 2.6, true);
    const hit = visualPose('hit', 300, 1800, 2.6, true);
    expect(attack.scaleY).toBeGreaterThan(1);
    expect(attack.scaleX).toBeLessThan(1);
    expect(hit.scaleY).toBeLessThan(1);
    expect(hit.scaleX).toBeGreaterThan(1);
    expect(hit.lift).toBe(0);
  });

  it('copes with a negative clock', () => {
    expect(Number.isFinite(visualPose('idle', -50, 1800, 2.6, true).lift)).toBe(true);
  });
});
