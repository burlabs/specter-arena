// SPECTER-SPIKE-ONLY
import { describe, expect, it } from 'vitest';
import { OVERLAP, buildCurtainGeometry, footprintRects, packQuads, quadsFromMask, smoothContacts, unpackQuads } from './curtain.ts';
import type { Quad } from './curtain.ts';

describe('quadsFromMask', () => {
  it('makes one quad per step-wide column run and groups neighbours into one card', () => {
    const w = 4;
    const h = 6;
    const mask = new Uint8Array(w * h);
    // a 4-wide, 3-tall blob: one card, one quad per column
    for (let y = 1; y <= 3; y += 1) for (let x = 0; x < w; x += 1) mask[y * w + x] = 1;
    const { quads, cards } = quadsFromMask(mask, w, h, { step: 1, gap: 0, minLen: 1, cardWidth: 10 });
    expect(quads).toHaveLength(4);
    expect(cards).toBe(1);
    expect(new Set(quads.map((q) => q.card)).size).toBe(1);
    for (const q of quads) {
      expect(q.y0).toBe(1);
      expect(q.y1).toBe(3);
      expect(q.vc).toBeGreaterThanOrEqual(q.y1 + 1);
    }
  });

  it('starts a new card once the gap between touching runs exceeds cardWidth', () => {
    const w = 25;
    const h = 3;
    const mask = new Uint8Array(w * h);
    for (let x = 0; x < w; x += 1) mask[1 * w + x] = 1;
    const { cards } = quadsFromMask(mask, w, h, { step: 1, gap: 0, minLen: 1, cardWidth: 10 });
    expect(cards).toBeGreaterThan(1);
  });

  it('continues card numbering from firstCard', () => {
    const w = 2;
    const h = 2;
    const mask = new Uint8Array(w * h).fill(1);
    const { quads } = quadsFromMask(mask, w, h, { step: 1, gap: 0, minLen: 1, cardWidth: 10 }, 5);
    expect(Math.min(...quads.map((q) => q.card))).toBe(5);
  });
});

describe('smoothContacts', () => {
  it('raises a shallow neighbour to the deepest contact within reach, never above its own bottom', () => {
    const quads: Quad[] = [
      { x: 0, y0: 0, y1: 10, vc: 11, card: 0 },
      { x: 1, y0: 0, y1: 4, vc: 5, card: 0 },
    ];
    const out = smoothContacts(quads, 1, 1);
    expect(out[1]!.vc).toBeGreaterThan(5);
    expect(out[1]!.vc).toBeGreaterThanOrEqual(out[1]!.y1 + 1);
  });

  it('is a no-op copy when reach is 0', () => {
    const quads: Quad[] = [{ x: 0, y0: 0, y1: 2, vc: 3, card: 0 }];
    expect(smoothContacts(quads, 1, 0)).toEqual(quads);
  });

  it('never bridges across different cards', () => {
    const quads: Quad[] = [
      { x: 0, y0: 0, y1: 10, vc: 11, card: 0 },
      { x: 1, y0: 0, y1: 4, vc: 5, card: 1 },
    ];
    const out = smoothContacts(quads, 1, 5);
    expect(out[1]!.vc).toBe(5);
  });
});

describe('packQuads and unpackQuads', () => {
  it('round-trips a list of quads', () => {
    const quads: Quad[] = [
      { x: 1, y0: 2, y1: 3, vc: 4, card: 5 },
      { x: 6, y0: 7, y1: 8, vc: 9, card: 10 },
    ];
    expect(unpackQuads(packQuads(quads))).toEqual(quads);
  });
});

describe('footprintRects', () => {
  it('spans from depth pixels above the contact row down to it, clamped to the quad top', () => {
    const quads: Quad[] = [{ x: 2, y0: 10, y1: 15, vc: 16, card: 0 }];
    const [rect] = footprintRects(quads, 3, 4);
    expect(rect).toEqual({ x0: 2, x1: 5, y0: 12, y1: 16 });
  });

  it('clamps to the quad top when depth exceeds the quad height', () => {
    const quads: Quad[] = [{ x: 0, y0: 10, y1: 12, vc: 13, card: 0 }];
    const [rect] = footprintRects(quads, 2, 50);
    expect(rect!.y0).toBe(10);
  });
});

describe('buildCurtainGeometry', () => {
  it('produces one quad (4 vertices, 6 indices) per input quad', () => {
    const quads: Quad[] = [
      { x: 0, y0: 0, y1: 4, vc: 5, card: 0 },
      { x: 10, y0: 2, y1: 6, vc: 7, card: 0 },
    ];
    const { position, uv, index } = buildCurtainGeometry(quads, 5);
    expect(position.length).toBe(quads.length * 12);
    expect(uv.length).toBe(quads.length * 8);
    expect(index.length).toBe(quads.length * 6);
    // uvs stay within the unit square
    for (const v of uv) expect(v).toBeGreaterThanOrEqual(0);
  });

  it('widens each quad by OVERLAP on both sides so neighbours overlap under orbit', () => {
    const { position } = buildCurtainGeometry([{ x: 20, y0: 0, y1: 2, vc: 3, card: 0 }], 5);
    expect(position[3]! - position[0]!).toBe(5 + 2 * OVERLAP);
    expect(OVERLAP).toBeGreaterThanOrEqual(4);
  });

  it('clamps overlap to the texture edges at x = 0', () => {
    const quads: Quad[] = [{ x: 0, y0: 0, y1: 2, vc: 3, card: 0 }];
    const { position } = buildCurtainGeometry(quads, 4);
    const x0 = position[0]!;
    expect(x0).toBe(0);
  });
});
