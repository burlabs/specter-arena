// SPECTER-SPIKE-ONLY: T07 corridor geometry as plain arrays (FP-39), so it can be tested without three.
import type { WorldPoint } from './worldConfig.ts';

export type RibbonData = { positions: number[]; indices: number[] };
export type HeightFn = (x: number, z: number) => number;

/** A flat strip of `width` along `points`, cut into steps of at most `step` units so it follows the ground height, lifted by `lift`. */
export function ribbonData(points: readonly WorldPoint[], width: number, step: number, height: HeightFn, lift: number): RibbonData {
  const positions: number[] = [];
  const indices: number[] = [];
  const half = width / 2;
  for (let index = 1; index < points.length; index += 1) {
    const from = points[index - 1]!;
    const to = points[index]!;
    const length = Math.hypot(to.x - from.x, to.z - from.z);
    if (length === 0) continue;
    const sideX = -(to.z - from.z) / length;
    const sideZ = (to.x - from.x) / length;
    const pieces = Math.max(1, Math.ceil(length / step));
    for (let piece = 0; piece <= pieces; piece += 1) {
      const t = piece / pieces;
      const x = from.x + (to.x - from.x) * t;
      const z = from.z + (to.z - from.z) * t;
      for (const side of [-half, half]) {
        const px = x + sideX * side;
        const pz = z + sideZ * side;
        positions.push(px, height(px, pz) + lift, pz);
      }
      if (piece > 0) {
        const base = positions.length / 3 - 4;
        indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
      }
    }
  }
  return { positions, indices };
}
