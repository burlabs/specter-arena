// SPECTER-SPIKE-ONLY: T08 bounded deterministic path search (FP-43). Grid A* over the walkable surface, then a swept-footprint-checked pull.
import type { WorldPoint } from '../worldConfig.ts';
import { distance, isWalkable, segmentWalkable, surfaceY } from './geometry.ts';
import type { Layer, NavConfig, NavPoint } from './navTypes.ts';

export const MAX_EXPANSIONS = 40_000;
const HALF_SPAN = 64;

export type PlannedPath = {
  points: readonly NavPoint[];
  length: number;
  revision: NavConfig['revision'];
};

type Cell = { i: number; j: number; layer: Layer };

const LAYERS: readonly Layer[] = ['ground', 'deck'];
const NEIGHBORS = [
  [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1], [0, 0],
] as const;

const cellKey = (cell: Cell) => ((cell.i + HALF_SPAN * 2) * HALF_SPAN * 4 + (cell.j + HALF_SPAN * 2)) * 2 + (cell.layer === 'ground' ? 0 : 1);
const center = (config: NavConfig, cell: Cell): WorldPoint => ({ x: cell.i * config.cell, z: cell.j * config.cell });

class Heap {
  private readonly items: { f: number; g: number; key: number; cell: Cell }[] = [];

  get size() {
    return this.items.length;
  }

  private before(a: { f: number; g: number; key: number }, b: { f: number; g: number; key: number }) {
    return a.f !== b.f ? a.f < b.f : a.g !== b.g ? a.g > b.g : a.key < b.key;
  }

  push(item: { f: number; g: number; key: number; cell: Cell }) {
    const items = this.items;
    items.push(item);
    let at = items.length - 1;
    while (at > 0) {
      const parent = (at - 1) >> 1;
      if (!this.before(items[at]!, items[parent]!)) break;
      [items[at], items[parent]] = [items[parent]!, items[at]!];
      at = parent;
    }
  }

  pop() {
    const items = this.items;
    const top = items[0]!;
    const last = items.pop()!;
    if (items.length > 0) {
      items[0] = last;
      let at = 0;
      for (;;) {
        const left = at * 2 + 1;
        const right = left + 1;
        let best = at;
        if (left < items.length && this.before(items[left]!, items[best]!)) best = left;
        if (right < items.length && this.before(items[right]!, items[best]!)) best = right;
        if (best === at) break;
        [items[at], items[best]] = [items[best]!, items[at]!];
        at = best;
      }
    }
    return top;
  }
}

/** Walkable cells within one cell of `p`, on every layer where `p` itself is walkable, that `p` can reach in a straight clear line. */
function cellsAround(config: NavConfig, p: WorldPoint): Cell[] {
  const out: Cell[] = [];
  const i0 = Math.round(p.x / config.cell);
  const j0 = Math.round(p.z / config.cell);
  for (const layer of LAYERS) {
    if (!isWalkable(config, p, layer)) continue;
    for (let di = -1; di <= 1; di += 1) {
      for (let dj = -1; dj <= 1; dj += 1) {
        const cell = { i: i0 + di, j: j0 + dj, layer };
        const at = center(config, cell);
        if (isWalkable(config, at, layer) && segmentWalkable(config, p, at, layer)) out.push(cell);
      }
    }
  }
  return out;
}

function layerOf(config: NavConfig, p: WorldPoint, prefer: Layer): Layer | null {
  const order = prefer === 'ground' ? LAYERS : [...LAYERS].reverse();
  return order.find((layer) => isWalkable(config, p, layer)) ?? null;
}

const cacheOf = new WeakMap<NavConfig, Map<string, PlannedPath | null>>();

/**
 * The shortest walkable path between two points, or null when there is none (an endpoint is blocked, the surfaces are cut apart,
 * or the search budget ran out). Same inputs always give the same path. Results are cached per config object.
 */
export function findPath(config: NavConfig, from: WorldPoint, to: WorldPoint): PlannedPath | null {
  const cacheKey = `${config.revision.routes}.${config.revision.obstacles}|${from.x.toFixed(3)},${from.z.toFixed(3)}|${to.x.toFixed(3)},${to.z.toFixed(3)}`;
  let cache = cacheOf.get(config);
  if (cache === undefined) cacheOf.set(config, (cache = new Map()));
  if (cache.has(cacheKey)) return cache.get(cacheKey) ?? null;
  const result = search(config, from, to);
  cache.set(cacheKey, result);
  return result;
}

function search(config: NavConfig, from: WorldPoint, to: WorldPoint): PlannedPath | null {
  const startLayer = layerOf(config, from, 'ground');
  const goalLayer = layerOf(config, to, 'ground');
  if (startLayer === null || goalLayer === null) return null;
  const goalCells = new Map<number, number>();
  for (const cell of cellsAround(config, to)) goalCells.set(cellKey(cell), distance(center(config, cell), to));
  if (goalCells.size === 0) return null;

  const best = new Map<number, number>();
  const parent = new Map<number, Cell | null>();
  const heap = new Heap();
  const h = (cell: Cell) => distance(center(config, cell), to);
  for (const cell of cellsAround(config, from)) {
    const g = distance(from, center(config, cell));
    const key = cellKey(cell);
    best.set(key, g);
    parent.set(key, null);
    heap.push({ f: g + h(cell), g, key, cell });
  }

  let finalCell: Cell | null = null;
  let expansions = 0;
  const closed = new Set<number>();
  while (heap.size > 0 && expansions < MAX_EXPANSIONS) {
    const item = heap.pop();
    const { cell, key, g } = item;
    if (closed.has(key)) continue;
    closed.add(key);
    expansions += 1;
    if (goalCells.has(key)) {
      finalCell = cell;
      break;
    }
    const here = center(config, cell);
    for (const [di, dj] of NEIGHBORS) {
      const diagonal = di !== 0 && dj !== 0;
      for (const layer of LAYERS) {
        if (layer !== cell.layer && diagonal) continue;
        if (layer === cell.layer && di === 0 && dj === 0) continue;
        const next: Cell = { i: cell.i + di, j: cell.j + dj, layer };
        const at = center(config, next);
        if (!isWalkable(config, at, layer)) continue;
        if (diagonal && (!isWalkable(config, { x: here.x + di * config.cell, z: here.z }, layer) || !isWalkable(config, { x: here.x, z: here.z + dj * config.cell }, layer))) continue;
        const nextKey = cellKey(next);
        const cost = g + distance(here, at);
        if (cost >= (best.get(nextKey) ?? Infinity)) continue;
        best.set(nextKey, cost);
        parent.set(nextKey, cell);
        heap.push({ f: cost + h(next), g: cost, key: nextKey, cell: next });
      }
    }
  }
  if (finalCell === null) return null;

  const chain: Cell[] = [];
  for (let at: Cell | null = finalCell; at !== null; at = parent.get(cellKey(at)) ?? null) chain.push(at);
  chain.reverse();
  const raw: NavPoint[] = [
    { ...from, layer: startLayer },
    ...chain.map((cell): NavPoint => ({ ...center(config, cell), layer: cell.layer })),
    { ...to, layer: goalLayer },
  ];
  return finish(config, pull(config, raw));
}

/** Drops waypoints a straight, clear line can skip. A line is only taken inside one layer, and every sample of it is rechecked. */
function pull(config: NavConfig, points: readonly NavPoint[]): NavPoint[] {
  const out: NavPoint[] = [points[0]!];
  let anchor = 0;
  while (anchor < points.length - 1) {
    let reach = anchor + 1;
    for (let candidate = anchor + 2; candidate < points.length; candidate += 1) {
      const a = points[anchor]!;
      const b = points[candidate]!;
      const sameLayer = points.slice(anchor, candidate + 1).every((point) => point.layer === a.layer);
      if (!sameLayer || !segmentWalkable(config, a, b, a.layer)) break;
      reach = candidate;
    }
    out.push(points[reach]!);
    anchor = reach;
  }
  return out;
}

function finish(config: NavConfig, points: readonly NavPoint[]): PlannedPath {
  const deduped = points.filter((point, index) => index === 0 || distance(point, points[index - 1]!) > 1e-9 || point.layer !== points[index - 1]!.layer);
  let length = 0;
  for (let index = 1; index < deduped.length; index += 1) length += distance(deduped[index - 1]!, deduped[index]!);
  return { points: deduped, length, revision: config.revision };
}

export type PathSample = NavPoint & { y: number; heading: WorldPoint };

/** The point `along` units from the start, measured along the path (clamped to its ends). Speed is steady because distance is arc length. */
export function samplePath(config: NavConfig, path: PlannedPath, along: number): PathSample {
  const points = path.points;
  const target = Math.max(0, Math.min(path.length, along));
  let walked = 0;
  for (let index = 1; index < points.length; index += 1) {
    const a = points[index - 1]!;
    const b = points[index]!;
    const span = distance(a, b);
    if (target <= walked + span || index === points.length - 1) {
      const t = span === 0 ? 1 : Math.max(0, Math.min(1, (target - walked) / span));
      const layer = t >= 1 ? b.layer : a.layer;
      const point: NavPoint = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, layer };
      return { ...point, y: surfaceY(config, point), heading: span === 0 ? { x: 1, z: 0 } : { x: (b.x - a.x) / span, z: (b.z - a.z) / span } };
    }
    walked += span;
  }
  const only = points[0]!;
  return { ...only, y: surfaceY(config, only), heading: { x: 1, z: 0 } };
}
