// SPECTER-SPIKE-ONLY: navigation for the painted map (FP-45). The baked pixel data (path centre lines, plazas, bridge decks, cut-out
// footprints) becomes a worldConfig-space NavConfig, so the existing navigator, slots and actor layer run on it unchanged.
import type { Blocker, Deck, NavConfig, Shape, WalkableSurface } from '../blockout/nav/navTypes.ts';
import { ACTOR_CLEARANCE, NAV_CELL } from '../blockout/nav/pilotNav.ts';
import type { WorldPoint } from '../blockout/worldConfig.ts';
import { MAP_H, MAP_W, NAV_TO_PX, pixelToNav } from './geometry.ts';

export type PxPoint = readonly [number, number];
export type Disc = { id: string; u: number; v: number; r: number };
export type DeckPx = { id: string; u: number; v: number; tu: number; tv: number; length: number; halfWidth: number };
/** Cut-out ground footprints as a bitmap over the painting, `cell` pixels per bit, row-major, base64. */
export type FootGrid = { cell: number; cols: number; rows: number; bits: string };
export type NavData = {
  centerlines: { id: string; points: PxPoint[] }[];
  plazas: Disc[];
  clearings: Disc[];
  decks: DeckPx[];
  /** Footprint discs near walkable ground, as blockers. */
  blockers: Disc[];
  entries: { ally: PxPoint; foe: PxPoint; grove: PxPoint };
  foot: FootGrid;
};

/** Proposed presentation choices, not user requirements. */
export const LANE_HALF_WIDTH_PX = 52;
export const DECK_HEIGHT = 0.45;
const px = (n: number): number => n / NAV_TO_PX;
const toWorld = ([u, v]: PxPoint): WorldPoint => pixelToNav(u, v);

export function packBits(bits: Uint8Array): string {
  const bytes = new Uint8Array(Math.ceil(bits.length / 8));
  bits.forEach((bit, i) => {
    if (bit) bytes[i >> 3]! |= 1 << (i & 7);
  });
  let text = '';
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text);
}
export function unpackBits(text: string, count: number): Uint8Array {
  const raw = atob(text);
  const out = new Uint8Array(count);
  for (let i = 0; i < count; i += 1) out[i] = (raw.charCodeAt(i >> 3) >> (i & 7)) & 1;
  return out;
}

/** True when image point (u, v) lies on a cut-out footprint. Outside the painting counts as blocked. */
export function isFootprint(grid: FootGrid, bits: Uint8Array, u: number, v: number): boolean {
  if (u < 0 || v < 0 || u >= MAP_W || v >= MAP_H) return true;
  return bits[Math.floor(v / grid.cell) * grid.cols + Math.floor(u / grid.cell)] === 1;
}

const disc = (d: Disc): Shape => ({ kind: 'circle', x: toWorld([d.u, d.v]).x, z: toWorld([d.u, d.v]).z, r: px(d.r) });

export function buildNavConfig(data: NavData): NavConfig {
  const surfaces: WalkableSurface[] = [
    ...data.centerlines.map((line): WalkableSurface => ({ id: line.id, shape: { kind: 'band', points: line.points.map(toWorld), halfWidth: px(LANE_HALF_WIDTH_PX) } })),
    ...data.plazas.map((d): WalkableSurface => ({ id: d.id, shape: disc(d) })),
    ...data.clearings.map((d): WalkableSurface => ({ id: d.id, shape: disc(d) })),
  ];
  const blockers: Blocker[] = data.blockers.map((d) => ({ id: d.id, kind: 'rock', shape: disc(d) }));
  const decks: Deck[] = data.decks.map((d) => {
    const c = toWorld([d.u, d.v]);
    const len = Math.hypot(d.tu, d.tv) || 1;
    // a pixel direction is a nav direction after the same linear map, so the tangent only needs renormalising
    return { id: d.id, center: c, tangent: { x: d.tu / len, z: d.tv / len }, length: px(d.length), halfWidth: px(d.halfWidth), height: DECK_HEIGHT };
  });
  return {
    revision: { routes: 2, obstacles: 2 },
    clearance: ACTOR_CLEARANCE,
    cell: NAV_CELL,
    surfaces,
    blockers,
    props: [],
    decks,
    clickShapes: { specter: 0.9, task: 0.8 },
    entries: { ally: toWorld(data.entries.ally), foe: toWorld(data.entries.foe), grove: toWorld(data.entries.grove) },
    groundHeight: () => 0,
  };
}
