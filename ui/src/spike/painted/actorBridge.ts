// SPECTER-SPIKE-ONLY: adapts a blockout `Actor` to the painted scene (FP-45).
import type { Mesh, MeshBasicMaterial } from 'three';
import type { Actor } from '../blockout/actors/actor.ts';
import type { PaintedActor } from './actorAdapter.ts';

/** The sprite plane's material, or null while the actor still shows its placeholder. */
export function asPainted(actor: Actor): PaintedActor {
  return {
    root: actor.root,
    visual: actor.visual,
    spriteMaterial: () => {
      const sprite = actor.visual.getObjectByName('sprite') as Mesh | undefined;
      return sprite === undefined ? null : (sprite.material as MeshBasicMaterial);
    },
  };
}
