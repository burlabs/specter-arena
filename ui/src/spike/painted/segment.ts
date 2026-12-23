// SPECTER-SPIKE-ONLY: semi-automatic matting for the painted-map bake (FP-45): colour keys, then masks. No ML, no network.
import { closeMask, dilate, distanceTo, removeSmall } from './raster.ts';
import type { PxPoint } from './paintedNav.ts';

export type Rgba = Uint8ClampedArray | Uint8Array;

/** Lilac flagstone and plaza: red and blue well above green. */
export function pathMask(rgba: Rgba, w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h);
  for (let i = 0; i < out.length; i += 1) {
    const r = rgba[i * 4]!;
    const g = rgba[i * 4 + 1]!;
    const b = rgba[i * 4 + 2]!;
    out[i] = r > g + 22 && b > g + 10 && r > 105 ? 1 : 0;
  }
  return out;
}

export type TreeOptions = { band: number; lawnReach: number; lawnRatio: number; closing: number; minArea: number };
export const DEFAULT_TREE: TreeOptions = { band: 95, lawnReach: 60, lawnRatio: 0.62, closing: 3, minArea: 140 };

/**
 * Pines and bushes near paths. Green or teal pixels (water is bluer, rock and path are redder) within `band` pixels of the path, minus the
 * bright lawn strip hugging the path, with the dark gaps between tiers closed. Deep forest, beyond `band`, stays painted.
 */
export function treeMask(rgba: Rgba, w: number, h: number, path: Uint8Array, options: Partial<TreeOptions> = {}): Uint8Array {
  const o = { ...DEFAULT_TREE, ...options };
  const dist = distanceTo(path, w, h);
  const green = new Uint8Array(w * h);
  for (let i = 0; i < green.length; i += 1) {
    const r = rgba[i * 4]!;
    const g = rgba[i * 4 + 1]!;
    const b = rgba[i * 4 + 2]!;
    const isGreen = g > r + 8 && b < g + 25;
    const lawn = g > 88 && r < 150 && r / g > o.lawnRatio && dist[i]! <= o.lawnReach;
    green[i] = isGreen && !lawn && dist[i]! <= o.band && dist[i]! > 3 ? 1 : 0;
  }
  const closed = closeMask(green, w, h, o.closing);
  for (let i = 0; i < closed.length; i += 1) if (dist[i]! <= 3 || dist[i]! > o.band) closed[i] = 0;
  return removeSmall(closed, w, h, o.minArea);
}

/** Cyan-white falling water: blue clearly above red, inside the given box. */
export function waterfallMask(rgba: Rgba, w: number, h: number, box: readonly [number, number, number, number]): Uint8Array {
  const out = new Uint8Array(w * h);
  const [x0, y0, x1, y1] = box;
  for (let y = Math.max(0, y0); y < Math.min(h, y1); y += 1) {
    for (let x = Math.max(0, x0); x < Math.min(w, x1); x += 1) {
      const i = (y * w + x) * 4;
      out[y * w + x] = rgba[i + 2]! > rgba[i]! + 55 && rgba[i + 1]! > rgba[i]! + 35 ? 1 : 0;
    }
  }
  return dilate(out, w, h, 1);
}

const dens = (pts: readonly PxPoint[], spacing: number): PxPoint[] => {
  const out: PxPoint[] = [pts[0]!];
  for (let i = 1; i < pts.length; i += 1) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / spacing));
    for (let k = 1; k <= n; k += 1) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  return out;
};

/** Pulls a hand-placed centre line onto the middle of the painted path: each sample moves to the middle of the path run on its normal. */
export function snapCenterline(points: readonly PxPoint[], path: Uint8Array, w: number, h: number, spacing = 14, search = 40): PxPoint[] {
  const samples = dens(points, spacing);
  const snapped = samples.map((p, i): PxPoint => {
    const a = samples[Math.max(0, i - 1)]!;
    const b = samples[Math.min(samples.length - 1, i + 1)]!;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / len;
    const ny = (b[0] - a[0]) / len;
    let best: [number, number] | null = null;
    let bestDistance = Infinity;
    let runStart: number | null = null;
    for (let t = -search; t <= search + 1; t += 1) {
      const x = Math.round(p[0] + nx * t);
      const y = Math.round(p[1] + ny * t);
      const inside = t <= search && x >= 0 && y >= 0 && x < w && y < h && path[y * w + x] === 1;
      if (inside && runStart === null) runStart = t;
      if (!inside && runStart !== null) {
        const mid = (runStart + t - 1) / 2;
        const distance = runStart <= 0 && t - 1 >= 0 ? 0 : Math.min(Math.abs(runStart), Math.abs(t - 1));
        if (distance < bestDistance) {
          bestDistance = distance;
          best = [p[0] + nx * mid, p[1] + ny * mid];
        }
        runStart = null;
      }
    }
    return best ?? p;
  });
  const smooth = (pts: PxPoint[]): PxPoint[] => pts.map((p, i) => (i === 0 || i === pts.length - 1 ? p : [(pts[i - 1]![0] + p[0] * 2 + pts[i + 1]![0]) / 4, (pts[i - 1]![1] + p[1] * 2 + pts[i + 1]![1]) / 4]));
  return smooth(smooth(snapped)).map(([u, v]): PxPoint => [Math.round(u * 10) / 10, Math.round(v * 10) / 10]);
}

/** Douglas-Peucker. */
export function simplify(points: readonly PxPoint[], tolerance: number): PxPoint[] {
  if (points.length < 3) return [...points];
  const a = points[0]!;
  const b = points[points.length - 1]!;
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  let far = 0;
  let farD = -1;
  for (let i = 1; i < points.length - 1; i += 1) {
    const d = Math.abs((b[0] - a[0]) * (a[1] - points[i]![1]) - (a[0] - points[i]![0]) * (b[1] - a[1])) / len;
    if (d > farD) {
      farD = d;
      far = i;
    }
  }
  if (farD <= tolerance) return [a, b];
  return [...simplify(points.slice(0, far + 1), tolerance).slice(0, -1), ...simplify(points.slice(far), tolerance)];
}
