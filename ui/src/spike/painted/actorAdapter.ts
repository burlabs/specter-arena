// SPECTER-SPIKE-ONLY: seats the existing hybrid actors (blockout/actors) on the painted map (FP-45). The navigator keeps working in
// worldConfig units; this module turns each actor's pose into the painted scene and stands its sprite upright like the cut-outs.
// A 3D character model replaces a sprite later through `ActorVisual`: only `setArt`-level code differs, never the placement.
import { COS_EL, NAV_TO_PX, navToScene } from './geometry.ts';

/** The slice of a three Object3D this module touches (structural, so tests need no renderer). */
export type Placeable = {
  position: { set: (x: number, y: number, z: number) => unknown };
  scale: { set: (x: number, y: number, z: number) => unknown };
  rotation: { y: number };
};
export type Facing = { quaternion: { identity: () => unknown } };
/** An actor as the painted scene needs it. `Actor` from blockout/actors/actor.ts satisfies this. */
export type PaintedActor = { root: Placeable; visual: Facing; spriteMaterial: () => { depthTest: boolean } | null };

/**
 * The hook for a future 3D character: anything with a root to place and a visual to face the camera. A sprite actor is the only
 * implementation today; a rigged model returns its own root and keeps the same placement code.
 */
export type ActorVisual = PaintedActor;

export type SceneTransform = { x: number; y: number; z: number; sx: number; sy: number; sz: number };

/** nav position (worldConfig units, y up) to the painted scene. Size scales by NAV_TO_PX; y is stretched by 1/cos(elevation) like a card. */
export function sceneTransform(pose: { x: number; y: number; z: number }): SceneTransform {
  const g = navToScene(pose.x, pose.z);
  return { x: g.x, y: pose.y * NAV_TO_PX, z: g.z, sx: NAV_TO_PX, sy: NAV_TO_PX / COS_EL, sz: NAV_TO_PX };
}

/**
 * Places one actor. Sprites stand vertical, so they sort against the cut-out curtains by depth. On a bridge deck the actor skips the
 * depth test (the bridge's cut-out is drawn at its near edge and would hide the deck otherwise).
 */
export function placeActor(actor: PaintedActor, pose: { x: number; y: number; z: number }, orbitDeg: number, onDeck: boolean): void {
  const t = sceneTransform(pose);
  actor.root.position.set(t.x, t.y, t.z);
  actor.root.scale.set(t.sx, t.sy, t.sz);
  actor.root.rotation.y = (orbitDeg * Math.PI) / 180;
  actor.visual.quaternion.identity();
  const material = actor.spriteMaterial();
  if (material !== null) material.depthTest = !onDeck;
}
