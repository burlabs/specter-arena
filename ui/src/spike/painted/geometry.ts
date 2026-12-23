// SPECTER-SPIKE-ONLY: painted-map camera and coordinate maths (FP-45). Pure; no three import.
import { ARENA_INTRINSIC } from '../../arena/mapLayout.ts';
import { WORLD_DEPTH, WORLD_WIDTH } from '../blockout/worldConfig.ts';

export const MAP_W = ARENA_INTRINSIC.width;
export const MAP_H = ARENA_INTRINSIC.height;
/** The painting's camera: orthographic, 38 degrees above the horizon (measured from the two stone circles). */
export const ELEVATION_DEG = 38;
const EL = (ELEVATION_DEG * Math.PI) / 180;
export const SIN_EL = Math.sin(EL);
export const COS_EL = Math.cos(EL);
/** The owner's decision: a fixed game camera with a small orbit allowance. */
export const ORBIT_LIMIT_DEG = 10;
export const clampOrbit = (deg: number): number => (Number.isFinite(deg) ? Math.max(-ORBIT_LIMIT_DEG, Math.min(ORBIT_LIMIT_DEG, deg)) : 0);

/** Scene units per nav (worldConfig) unit: the nav world is 100 wide, the painting 1672 px. */
export const NAV_TO_PX = MAP_W / WORLD_WIDTH;

/** Image pixel to the 3D ground: x = u, z = v / sin(elevation), so the orthographic camera reproduces the image 1:1. */
export const groundOf = (u: number, v: number) => ({ x: u, z: v / SIN_EL });
/** Nav world (worldConfig: x = (u/W - 0.5) * 100, z = (v/H - 0.5) * depth) to image pixels. */
export const navToPixel = (nx: number, nz: number) => ({ u: (nx / WORLD_WIDTH + 0.5) * MAP_W, v: (nz / WORLD_DEPTH + 0.5) * MAP_H });
export const pixelToNav = (u: number, v: number) => ({ x: (u / MAP_W - 0.5) * WORLD_WIDTH, z: (v / MAP_H - 0.5) * WORLD_DEPTH });
/** Nav world to the 3D scene: the pixel mapping above, then the 1 / sin(elevation) depth factor. */
export function navToScene(nx: number, nz: number): { x: number; z: number } {
  const { u, v } = navToPixel(nx, nz);
  return groundOf(u, v);
}
/** A card that stands at image point (u, v) and shows pixel row `row` (above the contact row `v`): its height above the ground. */
export const heightAbove = (contactV: number, row: number): number => (contactV - row) / COS_EL;
