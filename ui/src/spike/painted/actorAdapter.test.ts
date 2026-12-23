// SPECTER-SPIKE-ONLY
import { describe, expect, it } from 'vitest';
import { placeActor, sceneTransform } from './actorAdapter.ts';
import type { PaintedActor } from './actorAdapter.ts';
import { COS_EL, MAP_H, MAP_W, NAV_TO_PX, SIN_EL } from './geometry.ts';

function fake(material: { depthTest: boolean } | null): { actor: PaintedActor; log: Record<string, number[]> } {
  const log: Record<string, number[]> = {};
  const actor: PaintedActor = {
    root: { position: { set: (...a: number[]) => (log.p = a) }, scale: { set: (...a: number[]) => (log.s = a) }, rotation: { y: 0 } },
    visual: { quaternion: { identity: () => (log.q = [1]) } },
    spriteMaterial: () => material,
  };
  return { actor, log };
}

describe('sceneTransform', () => {
  it('puts the map centre at the centre of the ground plane with the 1/sin depth factor', () => {
    const t = sceneTransform({ x: 0, y: 0, z: 0 });
    expect(t.x).toBeCloseTo(MAP_W / 2);
    expect(t.z).toBeCloseTo(MAP_H / 2 / SIN_EL);
    expect(t.sx).toBeCloseTo(NAV_TO_PX);
    expect(t.sy).toBeCloseTo(NAV_TO_PX / COS_EL);
  });
  it('lifts a deck pose by its height in pixels', () => {
    expect(sceneTransform({ x: 0, y: 0.5, z: 0 }).y).toBeCloseTo(0.5 * NAV_TO_PX);
  });
});

describe('placeActor', () => {
  it('seats, scales, orbits and uprights the actor, and keeps the depth test on the ground', () => {
    const material = { depthTest: false };
    const { actor, log } = fake(material);
    placeActor(actor, { x: 10, y: 0, z: 5 }, 10, false);
    expect(log.p![0]).toBeGreaterThan(MAP_W / 2);
    expect(actor.root.rotation.y).toBeCloseTo((10 * Math.PI) / 180);
    expect(log.q).toEqual([1]);
    expect(material.depthTest).toBe(true);
  });
  it('turns the depth test off on a deck and tolerates a placeholder with no sprite', () => {
    const material = { depthTest: true };
    placeActor(fake(material).actor, { x: 0, y: 0, z: 0 }, 0, true);
    expect(material.depthTest).toBe(false);
    expect(() => placeActor(fake(null).actor, { x: 0, y: 0, z: 0 }, 0, true)).not.toThrow();
  });
});
