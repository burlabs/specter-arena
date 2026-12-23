// SPECTER-SPIKE-ONLY: patch-based fill for the ground under cut-outs (FP-45). Onion-peel order; each pixel takes the centre of the
// best-matching nearby patch (random search, SSD over the already-known part of its window). Deterministic: a seeded generator.
export type InpaintOptions = {
  /** Half window: the compared patch is (2 * patch + 1) pixels square. */
  patch: number;
  /** Candidates are drawn within this many pixels of the target. */
  radius: number;
  tries: number;
  /** Hole pixels deeper than this many layers from known ground are filled by neighbour averaging (never seen at +-10 degrees). */
  maxLayers: number;
  seed: number;
};
export const DEFAULT_INPAINT: InpaintOptions = { patch: 2, radius: 90, tries: 48, maxLayers: 26, seed: 7 };

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Fills `hole` pixels of `rgba` in place. `source` marks pixels that may be copied from (1) and must not be in the hole; pass a mask
 * that excludes other cut-outs and path tiles so the fill looks like the ground it replaces. Returns the number of pixels filled.
 */
export function inpaint(rgba: Uint8ClampedArray | Uint8Array, w: number, h: number, hole: Uint8Array, source: Uint8Array, options: Partial<InpaintOptions> = {}): number {
  const o = { ...DEFAULT_INPAINT, ...options };
  const rand = mulberry32(o.seed);
  const known = new Uint8Array(w * h);
  let remaining = 0;
  for (let i = 0; i < known.length; i += 1) {
    known[i] = hole[i] ? 0 : 1;
    remaining += hole[i] ? 1 : 0;
  }
  const original = new Uint8Array(known);
  const neighbours = [-1, 1, -w, w];
  let filled = 0;
  for (let layer = 0; remaining > 0; layer += 1) {
    const edge: number[] = [];
    for (let i = 0; i < known.length; i += 1) {
      if (known[i]) continue;
      const x = i % w;
      const y = (i - x) / w;
      if ((x > 0 && known[i - 1]) || (x < w - 1 && known[i + 1]) || (y > 0 && known[i - w]) || (y < h - 1 && known[i + w])) edge.push(i);
    }
    if (edge.length === 0) break;
    const writes: number[] = [];
    for (const i of edge) {
      const x = i % w;
      const y = (i - x) / w;
      let best = -1;
      if (layer < o.maxLayers) {
        let bestScore = Infinity;
        for (let t = 0; t < o.tries; t += 1) {
          const cx = x + Math.round((rand() * 2 - 1) * o.radius);
          const cy = y + Math.round((rand() * 2 - 1) * o.radius);
          if (cx < o.patch || cy < o.patch || cx >= w - o.patch || cy >= h - o.patch) continue;
          const c = cy * w + cx;
          if (!source[c] || !original[c]) continue;
          let score = 0;
          let n = 0;
          for (let dy = -o.patch; dy <= o.patch && score < bestScore; dy += 1) {
            for (let dx = -o.patch; dx <= o.patch; dx += 1) {
              const tx = x + dx;
              const ty = y + dy;
              if (tx < 0 || ty < 0 || tx >= w || ty >= h) continue;
              const ti = ty * w + tx;
              if (!known[ti]) continue;
              const ci = c + dy * w + dx;
              if (!original[ci]) continue;
              for (let ch = 0; ch < 3; ch += 1) {
                const d = rgba[ti * 4 + ch]! - rgba[ci * 4 + ch]!;
                score += d * d;
              }
              n += 1;
            }
          }
          if (n > 0 && score / n < bestScore) {
            bestScore = score / n;
            best = c;
          }
        }
      }
      if (best >= 0) writes.push(i, rgba[best * 4]!, rgba[best * 4 + 1]!, rgba[best * 4 + 2]!);
      else {
        let r = 0;
        let g = 0;
        let b = 0;
        let n = 0;
        for (const d of neighbours) {
          const j = i + d;
          if (j < 0 || j >= known.length || !known[j]) continue;
          if ((d === -1 && x === 0) || (d === 1 && x === w - 1)) continue;
          r += rgba[j * 4]!;
          g += rgba[j * 4 + 1]!;
          b += rgba[j * 4 + 2]!;
          n += 1;
        }
        writes.push(i, r / n, g / n, b / n);
      }
    }
    for (let k = 0; k < writes.length; k += 4) {
      const i = writes[k]!;
      rgba[i * 4] = writes[k + 1]!;
      rgba[i * 4 + 1] = writes[k + 2]!;
      rgba[i * 4 + 2] = writes[k + 3]!;
      known[i] = 1;
      remaining -= 1;
      filled += 1;
    }
  }
  return filled;
}
