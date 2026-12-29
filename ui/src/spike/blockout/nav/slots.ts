// SPECTER-SPIKE-ONLY: T08 encounter slots (FP-43). Candidate staging spots on the lane and in the clearing, validated against the walkable surface.
import type { WorldPoint } from '../worldConfig.ts';
import { deckLocal, isWalkable } from './geometry.ts';
import type { NavConfig } from './navTypes.ts';
import { findPath, samplePath } from './pathfinder.ts';

export type Pool = 'ally' | 'foe' | 'grove';

export type Slot = { id: string; pool: Pool; point: WorldPoint };

/** Proposed presentation choices, not user requirements. */
export const SLOT_ROW_SPACING = 2;
export const SLOT_LATERAL = 2;
export const BRIDGE_MARGIN = 2;
export const MIN_STAGE_DISTANCE = 10;
const STAGING_REACH = 5;
const LATERALS = [['c', 0], ['l', 1], ['r', -1]] as const;
const GROVE_RINGS = [[2.2, 6], [4.2, 12]] as const;

const cache = new WeakMap<NavConfig, readonly Slot[]>();

/** The arc distance along the spine at which the deck centre is crossed. Without a deck, the middle of the spine. */
function crossingDistance(config: NavConfig, spineLength: number, sample: (d: number) => WorldPoint): number {
  const deck = config.decks[0];
  if (deck === undefined) return spineLength / 2;
  let best = spineLength / 2;
  let bestAbs = Infinity;
  for (let d = 0; d <= spineLength; d += 0.25) {
    const along = Math.abs(deckLocal(deck, sample(d)).along);
    if (along < bestAbs) {
      bestAbs = along;
      best = d;
    }
  }
  return best;
}

/**
 * Every slot of the config in a fixed order (when the two entries are cut apart there is no spine, so each side stages in a grid around
 * its own entry instead): allied rows, then foe rows (each row nearest the bridge first, centre then left then
 * right), then the clearing rings. A slot exists only if it is walkable and reachable from its pool's entry, so a blocker removes
 * slots without renumbering the others: ids come from the row and side, never from a position in a filtered list.
 */
export function buildSlots(config: NavConfig): readonly Slot[] {
  const known = cache.get(config);
  if (known !== undefined) return known;
  const slots: Slot[] = [];
  const minimumGap = 2 * Math.max(config.clickShapes.specter, config.clickShapes.task);
  const accept = (id: string, pool: Pool, point: WorldPoint, from: WorldPoint) => {
    if (!isWalkable(config, point, 'ground')) return;
    if (slots.some((other) => Math.hypot(other.point.x - point.x, other.point.z - point.z) < minimumGap)) return;
    if (findPath(config, from, point) === null) return;
    slots.push({ id, pool, point });
  };

  const spine = findPath(config, config.entries.ally, config.entries.foe);
  if (spine !== null) {
    const sample = (d: number) => samplePath(config, spine, d);
    const mid = crossingDistance(config, spine.length, sample);
    const half = Math.max((config.decks[0]?.length ?? 0) / 2 + BRIDGE_MARGIN, MIN_STAGE_DISTANCE / 2);
    const rows = Math.ceil(spine.length / SLOT_ROW_SPACING);
    for (const [pool, direction, entry] of [['ally', -1, config.entries.ally], ['foe', 1, config.entries.foe]] as const) {
      for (let row = 0; row < rows; row += 1) {
        const d = mid + direction * (half + row * SLOT_ROW_SPACING);
        if (d < 0 || d > spine.length) break;
        const base = sample(d);
        for (const [name, side] of LATERALS) {
          const point = { x: base.x - base.heading.z * side * SLOT_LATERAL, z: base.z + base.heading.x * side * SLOT_LATERAL };
          accept(`${pool}:r${row}${name}`, pool, point, entry);
        }
      }
    }
  }

  if (spine === null) {
    for (const [pool, entry] of [['ally', config.entries.ally], ['foe', config.entries.foe]] as const) {
      const cells = [];
      for (let i = -STAGING_REACH; i <= STAGING_REACH; i += 1) for (let j = -STAGING_REACH; j <= STAGING_REACH; j += 1) cells.push({ i, j, from: Math.hypot(i, j) });
      cells.sort((a, b) => a.from - b.from || a.i - b.i || a.j - b.j);
      for (const { i, j } of cells) accept(`${pool}:s${i}_${j}`, pool, { x: entry.x + i * SLOT_LATERAL, z: entry.z + j * SLOT_LATERAL }, entry);
    }
  }

  const grove = config.entries.grove;
  GROVE_RINGS.forEach(([radius, count], ring) => {
    for (let index = 0; index < count; index += 1) {
      const angle = (index / count) * Math.PI * 2;
      accept(`grove:ring${ring}:${index}`, 'grove', { x: grove.x + Math.cos(angle) * radius, z: grove.z + Math.sin(angle) * radius }, config.entries.ally);
    }
  });
  cache.set(config, slots);
  return slots;
}

export const poolSlots = (config: NavConfig, pool: Pool) => buildSlots(config).filter((slot) => slot.pool === pool);
