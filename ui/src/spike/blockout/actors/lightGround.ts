// SPECTER-SPIKE-ONLY: T09 pale ground (FP-44). Dev only: lets a screenshot show sprite edges on light ground as well as the dark default.
import { Color, Group, Mesh, MeshStandardMaterial } from 'three';
import type { Scene } from 'three';

export const LIGHT_BACKGROUND = 0xf1ecfa;
export const LIGHT_GROUND = 0xe4dcf5;

export function lightenGround(scene: Scene, world: Group): void {
  scene.background = new Color(LIGHT_BACKGROUND);
  const ground = world.getObjectByName('ground') as Mesh | undefined;
  (ground?.material as MeshStandardMaterial | undefined)?.color.setHex(LIGHT_GROUND);
}
