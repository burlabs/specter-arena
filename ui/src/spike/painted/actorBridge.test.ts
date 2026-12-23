// SPECTER-SPIKE-ONLY
import { Texture } from 'three';
import { describe, expect, it } from 'vitest';
import { createActor } from '../blockout/actors/actor.ts';
import type { ActorSpec } from '../blockout/actors/actorSpec.ts';
import { placeActor } from './actorAdapter.ts';
import { asPainted } from './actorBridge.ts';

const spec: ActorSpec = { id: 'a', kind: 'specter', artKey: 'hero-reeve-sprite', label: 'A', size: 3, anchor: [0.5, 0.9], idleMs: 1800, minion: null };

describe('asPainted', () => {
  it('has no sprite material while the placeholder shows, then the sprite material once art arrives', () => {
    const actor = createActor(spec, 0.9);
    const painted = asPainted(actor);
    expect(painted.spriteMaterial()).toBeNull();
    actor.setArt(new Texture());
    expect(painted.spriteMaterial()).not.toBeNull();
  });
  it('places a real actor upright with the vertical-card scale', () => {
    const actor = createActor(spec, 0.9);
    actor.setArt(new Texture());
    placeActor(asPainted(actor), { x: 0, y: 0, z: 0 }, 0, true);
    expect(actor.root.scale.y).toBeGreaterThan(actor.root.scale.x);
    expect(asPainted(actor).spriteMaterial()!.depthTest).toBe(false);
    expect(actor.visual.quaternion.w).toBe(1);
  });
});
