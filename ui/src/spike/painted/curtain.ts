// SPECTER-SPIKE-ONLY: cut-out "curtains" for the painted map (FP-45). A cut-out object is a row of narrow vertical quads; each quad
// stands at its own ground contact line, so a cluster of trees has the right depth at every column without hundreds of cards.
import { columnRuns } from './raster.ts';
import { COS_EL, SIN_EL, MAP_H, MAP_W } from './geometry.ts';

/** One quad: image columns [x, x + step), image rows [y0, y1], ground contact row vc, owning card. */
export type Quad = { x: number; y0: number; y1: number; vc: number; card: number };
export type QuadOptions = { step: number; gap: number; minLen: number; cardWidth: number; /** Contact smoothing reach, in quads each side. */ reach?: number };

/** Quads of one mask. Cards are chains of neighbouring quads whose row ranges overlap, cut at `cardWidth` pixels. */
export function quadsFromMask(mask: Uint8Array, w: number, h: number, opts: QuadOptions, firstCard = 0): { quads: Quad[]; cards: number } {
  const quads: Quad[] = [];
  const cardStart = new Map<number, number>();
  const column = new Uint8Array(h);
  let next = firstCard;
  let previous: Quad[] = [];
  for (let x = 0; x < w; x += opts.step) {
    column.fill(0);
    for (let c = x; c < Math.min(w, x + opts.step); c += 1) for (let y = 0; y < h; y += 1) if (mask[y * w + c]) column[y] = 1;
    const current: Quad[] = [];
    for (const run of columnRuns(column, 1, h, 0, opts.gap, opts.minLen)) {
      const touching = previous.find((q) => q.y0 <= run.y1 && q.y1 >= run.y0);
      let card: number;
      if (touching !== undefined && x - cardStart.get(touching.card)! < opts.cardWidth) card = touching.card;
      else {
        card = next;
        next += 1;
        cardStart.set(card, x);
      }
      current.push({ x, y0: run.y0, y1: run.y1, vc: run.y1 + 1, card });
    }
    quads.push(...current);
    previous = current;
  }
  return { quads: smoothContacts(quads, opts.step, opts.reach ?? 0), cards: next - firstCard };
}

/** Each quad is this many pixels wider on both sides, so a depth step between neighbours cannot open a seam under a small orbit. */
export const OVERLAP = 1;

/** Index-and-vertex arrays for the quads, with uv into the full-map cut-out texture. `step` is the quad width. */
export function buildCurtainGeometry(quads: readonly Quad[], step: number, w = MAP_W, h = MAP_H) {
  const position = new Float32Array(quads.length * 12);
  const uv = new Float32Array(quads.length * 8);
  const index = new Uint32Array(quads.length * 6);
  quads.forEach((q, i) => {
    const z = q.vc / SIN_EL;
    const yb = (q.vc - (q.y1 + 1)) / COS_EL;
    const yt = (q.vc - q.y0) / COS_EL;
    const x0 = Math.max(0, q.x - OVERLAP);
    const x1 = Math.min(w, q.x + step + OVERLAP);
    position.set([x0, yb, z, x1, yb, z, x1, yt, z, x0, yt, z], i * 12);
    const vb = 1 - (q.y1 + 1) / h;
    const vt = 1 - q.y0 / h;
    uv.set([x0 / w, vb, x1 / w, vb, x1 / w, vt, x0 / w, vt], i * 8);
    index.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
  });
  return { position, uv, index };
}

export type FootRect = { x0: number; x1: number; y0: number; y1: number };
/** The ground each quad stands on: its columns, from `depth` pixels above the contact row down to it. */
export const footprintRects = (quads: readonly Quad[], step: number, depth: number): FootRect[] =>
  quads.map((q) => ({ x0: q.x, x1: q.x + step, y0: Math.max(q.y0, q.vc - depth), y1: q.vc }));

/** Packs quads as flat integer rows [x, y0, y1, vc, card] for the baked JSON. */
export const packQuads = (quads: readonly Quad[]): number[][] => quads.map((q) => [q.x, q.y0, q.y1, q.vc, q.card]);
export const unpackQuads = (rows: readonly (readonly number[])[]): Quad[] => rows.map(([x, y0, y1, vc, card]) => ({ x: x!, y0: y0!, y1: y1!, vc: vc!, card: card! }));

/**
 * Neighbouring quads of one card get a common contact: first the deepest bottom within `reach` quads, then an average of those, never
 * above the quad's own bottom (rows under the contact line would sink below the ground). Without this, a zigzag treeline puts
 * neighbouring quads at very different depths, and orbiting opens seams between them.
 */
export function smoothContacts(quads: readonly Quad[], step: number, reach: number): Quad[] {
  if (reach <= 0) return [...quads];
  const near = (a: Quad, b: Quad) => a.card === b.card && Math.abs(a.x - b.x) <= reach * step && a.y0 <= b.y1 + 12 && a.y1 + 12 >= b.y0;
  const deepest = quads.map((q) => quads.reduce((m, o) => (near(q, o) ? Math.max(m, o.y1 + 1) : m), q.y1 + 1));
  return quads.map((q, i) => {
    let sum = 0;
    let n = 0;
    quads.forEach((o, j) => {
      if (near(q, o)) {
        sum += deepest[j]!;
        n += 1;
      }
    });
    return { ...q, vc: Math.max(q.y1 + 1, Math.round(sum / n)) };
  });
}
