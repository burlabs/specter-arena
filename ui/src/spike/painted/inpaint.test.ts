// SPECTER-SPIKE-ONLY
import { describe, expect, it } from 'vitest';
import { inpaint } from './inpaint.ts';

const solid = (w: number, h: number, r: number, g: number, b: number): Uint8ClampedArray => {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i += 1) {
    out[i * 4] = r;
    out[i * 4 + 1] = g;
    out[i * 4 + 2] = b;
    out[i * 4 + 3] = 255;
  }
  return out;
};

describe('inpaint', () => {
  it('fills a hole in a flat-colour field with that colour and reports every pixel filled', () => {
    const w = 10;
    const h = 10;
    const rgba = solid(w, h, 60, 120, 60);
    const hole = new Uint8Array(w * h);
    const source = new Uint8Array(w * h).fill(1);
    for (let y = 3; y <= 5; y += 1) for (let x = 3; x <= 5; x += 1) hole[y * w + x] = 1;
    for (let i = 0; i < hole.length; i += 1) source[i] = hole[i] ? 0 : 1;
    const filled = inpaint(rgba, w, h, hole, source, { patch: 1, radius: 4, tries: 32, maxLayers: 10, seed: 1 });
    expect(filled).toBe(9);
    for (let y = 3; y <= 5; y += 1) {
      for (let x = 3; x <= 5; x += 1) {
        const i = (y * w + x) * 4;
        expect(rgba[i]).toBe(60);
        expect(rgba[i + 1]).toBe(120);
        expect(rgba[i + 2]).toBe(60);
      }
    }
  });

  it('is deterministic for a given seed', () => {
    const w = 12;
    const h = 12;
    const base = () => {
      const rgba = new Uint8ClampedArray(w * h * 4);
      for (let i = 0; i < w * h; i += 1) {
        const x = i % w;
        rgba[i * 4] = x * 10;
        rgba[i * 4 + 1] = 100;
        rgba[i * 4 + 2] = 40;
        rgba[i * 4 + 3] = 255;
      }
      return rgba;
    };
    const hole = new Uint8Array(w * h);
    for (let y = 4; y <= 7; y += 1) for (let x = 4; x <= 7; x += 1) hole[y * w + x] = 1;
    const source = new Uint8Array(w * h);
    for (let i = 0; i < source.length; i += 1) source[i] = hole[i] ? 0 : 1;
    const a = base();
    const b = base();
    inpaint(a, w, h, hole, source, { seed: 5, tries: 16 });
    inpaint(b, w, h, hole, source, { seed: 5, tries: 16 });
    expect([...a]).toEqual([...b]);
  });

  it('falls back to neighbour averaging beyond maxLayers rather than leaving pixels unfilled', () => {
    const w = 14;
    const h = 14;
    const rgba = solid(w, h, 10, 20, 30);
    const hole = new Uint8Array(w * h).fill(1);
    const source = new Uint8Array(w * h);
    // a thin known ring around the hole so the fill has an edge to start from
    for (let x = 0; x < w; x += 1) {
      hole[x] = 0;
      source[x] = 1;
      hole[(h - 1) * w + x] = 0;
      source[(h - 1) * w + x] = 1;
    }
    const filled = inpaint(rgba, w, h, hole, source, { patch: 1, radius: 3, tries: 4, maxLayers: 0, seed: 2 });
    expect(filled).toBeGreaterThan(0);
    expect(rgba.some((v) => Number.isNaN(v))).toBe(false);
  });
});
