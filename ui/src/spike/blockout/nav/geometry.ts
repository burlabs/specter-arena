// SPECTER-SPIKE-ONLY: T08 geometry helpers (FP-43).
import { distanceToPolyline } from '../worldConfig.ts';
import type { WorldPoint } from '../worldConfig.ts';
import type { Deck, NavConfig, NavPoint, Shape } from './navTypes.ts';

/** Negative inside the shape, zero on its edge. */
export function signedDistance(p: WorldPoint, shape: Shape): number {
  return shape.kind === 'circle' ? Math.hypot(p.x - shape.x, p.z - shape.z) - shape.r : distanceToPolyline(p, shape.points) - shape.halfWidth;
}

export const distance = (a: WorldPoint, b: WorldPoint) => Math.hypot(a.x - b.x, a.z - b.z);

/** Deck-local coordinates: `along` the crossing and `across` it. */
export function deckLocal(deck: Deck, p: WorldPoint): { along: number; across: number } {
  const dx = p.x - deck.center.x;
  const dz = p.z - deck.center.z;
  return { along: dx * deck.tangent.x + dz * deck.tangent.z, across: -dx * deck.tangent.z + dz * deck.tangent.x };
}

export function onDeck(config: NavConfig, p: WorldPoint): Deck | null {
  for (const deck of config.decks) {
    const local = deckLocal(deck, p);
    if (Math.abs(local.along) <= deck.length / 2 && Math.abs(local.across) <= deck.halfWidth - config.clearance) return deck;
  }
  return null;
}

export function onGround(config: NavConfig, p: WorldPoint): boolean {
  if (!config.surfaces.some((surface) => signedDistance(p, surface.shape) <= -config.clearance)) return false;
  return config.blockers.every((blocker) => signedDistance(p, blocker.shape) >= config.clearance);
}

export function isWalkable(config: NavConfig, p: WorldPoint, layer: NavPoint['layer']): boolean {
  return layer === 'ground' ? onGround(config, p) : onDeck(config, p) !== null;
}

const SAMPLE_STEP = 0.1;

/** True when every sampled point of the straight segment is walkable on `layer`. Swept footprint: walkability already carries the clearance radius. */
export function segmentWalkable(config: NavConfig, a: WorldPoint, b: WorldPoint, layer: NavPoint['layer']): boolean {
  const steps = Math.max(1, Math.ceil(distance(a, b) / SAMPLE_STEP));
  for (let step = 0; step <= steps; step += 1) {
    const t = step / steps;
    if (!isWalkable(config, { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, layer)) return false;
  }
  return true;
}

export function surfaceY(config: NavConfig, p: NavPoint): number {
  if (p.layer === 'ground') return config.groundHeight(p.x, p.z);
  return (onDeck(config, p) ?? config.decks[0]!).height;
}
