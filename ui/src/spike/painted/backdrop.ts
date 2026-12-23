// SPECTER-SPIKE-ONLY: far layer helpers for the painted map (FP-45): fog noise, animation clock, backdrop placement.
import { COS_EL, SIN_EL } from './geometry.ts';

/** Reduced motion: the `?motion=off` override or the OS preference. `matches` is the result of `(prefers-reduced-motion: reduce)`. */
export const wantsReducedMotion = (search: string, matches: boolean): boolean => new URLSearchParams(search).get('motion') === 'off' || matches;

/** Animation time in seconds. Reduced motion freezes every animated layer at 0, so nothing moves. */
export const motionTime = (nowMs: number, reducedMotion: boolean): number => (reducedMotion ? 0 : nowMs / 1000);

/**
 * The backdrop plane lies `drop` units under the island. To stay put head-on it moves back by drop / tan(elevation); orbiting then
 * gives it a small parallax against the island, which is what makes it read as a far layer.
 */
export const backdropShift = (drop: number): { y: number; z: number } => ({ y: -drop, z: -(drop * COS_EL) / SIN_EL });

function hash(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Tileable value-noise fbm in 0..255, `size` square. Deterministic for a seed. */
export function fogNoise(size: number, seed: number, octaves = 4): Uint8ClampedArray {
  const out = new Uint8ClampedArray(size * size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let sum = 0;
      let amp = 1;
      let norm = 0;
      for (let o = 0; o < octaves; o += 1) {
        const cells = 4 << o;
        const fx = (x / size) * cells;
        const fy = (y / size) * cells;
        const x0 = Math.floor(fx);
        const y0 = Math.floor(fy);
        const tx = fx - x0;
        const ty = fy - y0;
        const sx = tx * tx * (3 - 2 * tx);
        const sy = ty * ty * (3 - 2 * ty);
        const at = (cx: number, cy: number) => hash(cx % cells, cy % cells, seed + o);
        const top = at(x0, y0) * (1 - sx) + at(x0 + 1, y0) * sx;
        const bottom = at(x0, y0 + 1) * (1 - sx) + at(x0 + 1, y0 + 1) * sx;
        sum += (top * (1 - sy) + bottom * sy) * amp;
        norm += amp;
        amp *= 0.5;
      }
      out[y * size + x] = (sum / norm) * 255;
    }
  }
  return out;
}
