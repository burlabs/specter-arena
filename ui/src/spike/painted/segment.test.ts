// SPECTER-SPIKE-ONLY
import { describe, expect, it } from 'vitest';
import { pathMask, simplify, snapCenterline, treeMask, waterfallMask } from './segment.ts';

const rgbaOf = (w: number, h: number, pixel: (x: number, y: number) => [number, number, number]): Uint8Array => {
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const [r, g, b] = pixel(x, y);
      const i = (y * w + x) * 4;
      out[i] = r;
      out[i + 1] = g;
      out[i + 2] = b;
      out[i + 3] = 255;
    }
  }
  return out;
};

describe('pathMask', () => {
  it('keys lilac flagstone (red and blue above green) and rejects plain green', () => {
    const rgba = rgbaOf(2, 1, (x) => (x === 0 ? [180, 120, 160] : [60, 140, 70]));
    expect([...pathMask(rgba, 2, 1)]).toEqual([1, 0]);
  });
});

describe('treeMask', () => {
  it('keeps green near the path outside the lawn strip, and drops deep-forest green beyond the band', () => {
    const w = 12;
    const h = 1;
    const path = new Uint8Array(w);
    path[0] = 1;
    // x=1: bright lawn (dropped), x=4: forest green within band (kept), x=11: green far beyond band (dropped)
    const rgba = rgbaOf(w, h, (x) => {
      if (x === 0) return [180, 120, 160];
      if (x === 1) return [130, 150, 40];
      if (x === 4) return [20, 90, 60];
      if (x === 11) return [20, 90, 60];
      return [40, 45, 42];
    });
    const mask = treeMask(rgba, w, h, path, { band: 6, lawnReach: 2, lawnRatio: 0.62, closing: 0, minArea: 1 });
    expect(mask[1]).toBe(0);
    expect(mask[4]).toBe(1);
    expect(mask[11]).toBe(0);
  });
});

describe('waterfallMask', () => {
  it('keys cyan-white water inside the box, and never a pixel far outside the box or the dilation reach', () => {
    const w = 8;
    const h = 1;
    const rgba = rgbaOf(w, h, () => [10, 80, 200]);
    const mask = waterfallMask(rgba, w, h, [0, 0, 2, 1]);
    expect(mask[0]).toBe(1);
    expect(mask[5]).toBe(0); // three pixels past the box edge: out of dilation reach
  });

  it('ignores a non-water pixel inside the box', () => {
    const w = 4;
    const h = 1;
    const rgba = rgbaOf(w, h, () => [40, 45, 42]);
    const mask = waterfallMask(rgba, w, h, [0, 0, w, h]);
    expect([...mask]).toEqual(new Array(w).fill(0));
  });
});

describe('snapCenterline', () => {
  it('pulls a point onto the middle of a wide path run on its normal', () => {
    const w = 20;
    const h = 20;
    const path = new Uint8Array(w * h);
    for (let x = 0; x < w; x += 1) for (let y = 8; y <= 12; y += 1) path[y * w + x] = 1;
    const points: [number, number][] = [
      [2, 6],
      [10, 6],
      [18, 6],
    ];
    const out = snapCenterline(points, path, w, h, 4, 10);
    for (const [, v] of out) expect(v).toBeGreaterThan(7);
    expect(out.length).toBeGreaterThan(0);
  });

  it('keeps the original point when nothing walkable is in range', () => {
    const w = 10;
    const h = 10;
    const path = new Uint8Array(w * h);
    const points: [number, number][] = [
      [1, 1],
      [8, 8],
    ];
    const out = snapCenterline(points, path, w, h, 4, 3);
    expect(out[0]![0]).toBeCloseTo(1, 0);
  });
});

describe('simplify', () => {
  it('drops a collinear midpoint', () => {
    const out = simplify(
      [
        [0, 0],
        [5, 0.01],
        [10, 0],
      ],
      0.5,
    );
    expect(out).toEqual([
      [0, 0],
      [10, 0],
    ]);
  });

  it('keeps a point far enough from the chord', () => {
    const out = simplify(
      [
        [0, 0],
        [5, 5],
        [10, 0],
      ],
      0.5,
    );
    expect(out).toEqual([
      [0, 0],
      [5, 5],
      [10, 0],
    ]);
  });

  it('returns short inputs unchanged', () => {
    const points: [number, number][] = [
      [0, 0],
      [1, 1],
    ];
    expect(simplify(points, 1)).toEqual(points);
  });
});
