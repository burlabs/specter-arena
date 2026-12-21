import { describe, expect, it } from 'vitest';
import { PILOT } from '../worldConfig.ts';
import { distance, deckLocal, isWalkable, onDeck, segmentWalkable, signedDistance, surfaceY } from './geometry.ts';
import { band, circle, corridor, rock, testNav } from './navTestKit.ts';
import { findPath, samplePath } from './pathfinder.ts';
import type { PlannedPath } from './pathfinder.ts';
import { ACTOR_CLEARANCE, NAV_REVISION, PILOT_NAV } from './pilotNav.ts';
import type { Blocker, NavConfig } from './navTypes.ts';

const segmentsOf = (path: PlannedPath) => path.points.slice(1).map((point, index) => [path.points[index]!, point] as const);

function distanceToSegment(p: { x: number; z: number }, a: { x: number; z: number }, b: { x: number; z: number }) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / ((dx * dx + dz * dz) || 1)));
  return Math.hypot(p.x - (a.x + t * dx), p.z - (a.z + t * dz));
}

function expectClearOfCircles(config: NavConfig, path: PlannedPath) {
  const circles = config.blockers.flatMap((blocker: Blocker) => (blocker.shape.kind === 'circle' ? [blocker.shape] : []));
  for (const [a, b] of segmentsOf(path)) for (const c of circles) expect(distanceToSegment(c, a, b)).toBeGreaterThanOrEqual(c.r + config.clearance - 1e-6);
}

describe('pilot navigation data', () => {
  it('derives surfaces and the deck from the FP-39 world configuration and carries revision numbers', () => {
    expect(PILOT_NAV.revision).toEqual(NAV_REVISION);
    expect(PILOT_NAV.surfaces.map((surface) => surface.id)).toEqual(['mid-lane', 'jungle-approach', 'east-clearing']);
    expect(PILOT_NAV.decks[0]).toMatchObject({ center: PILOT.bridgeCenter, height: PILOT.bridgeHeight });
    expect(PILOT_NAV.entries.ally).toEqual(PILOT.lane[0]);
    expect(PILOT_NAV.entries.grove).toEqual(PILOT.clearing);
    expect(PILOT_NAV.clearance).toBe(ACTOR_CLEARANCE);
  });

  it('keeps walkable surface, blocker footprints, visual bounds and click shapes as four separate sets', () => {
    const blockerIds = new Set(PILOT_NAV.blockers.map((blocker) => blocker.id));
    expect(PILOT_NAV.surfaces.some((surface) => blockerIds.has(surface.id))).toBe(false);
    expect(PILOT_NAV.props.some((prop) => blockerIds.has(prop.id))).toBe(false);
    expect(PILOT_NAV.clickShapes.specter).toBeGreaterThan(0);
    expect(PILOT_NAV.clickShapes.task).toBeGreaterThan(0);
  });

  it('gives a tree a canopy that is wider than its trunk and does not block anything', () => {
    const trunk = PILOT_NAV.blockers.find((blocker) => blocker.kind === 'trunk')!.shape;
    const canopy = PILOT_NAV.props.find((prop) => prop.kind === 'canopy')!;
    expect(canopy.blockerId).toBeNull();
    expect(canopy.shape).toMatchObject({ kind: 'circle', x: (trunk as { x: number }).x, z: (trunk as { z: number }).z });
    expect((canopy.shape as { r: number }).r).toBeGreaterThan((trunk as { r: number }).r * 4);
    const underCanopy = { x: (trunk as { x: number }).x - 2, z: (trunk as { z: number }).z };
    expect(signedDistance(underCanopy, canopy.shape)).toBeLessThan(0);
    const branchPath = findPath(PILOT_NAV, PILOT_NAV.entries.ally, PILOT_NAV.entries.grove);
    expect(branchPath).not.toBeNull();
  });

  it('inflates every blocker by the actor clearance radius', () => {
    const [firstRock] = PILOT_NAV.blockers.filter((blocker) => blocker.kind === 'rock');
    const shape = firstRock!.shape as { x: number; z: number; r: number };
    expect(isWalkable(PILOT_NAV, { x: shape.x, z: shape.z + shape.r + ACTOR_CLEARANCE - 0.05 }, 'ground')).toBe(false);
    expect(isWalkable(PILOT_NAV, { x: shape.x, z: shape.z }, 'ground')).toBe(false);
  });
});

describe('findPath on the pilot slice', () => {
  const pairs = [
    ['ally entry to foe entry', PILOT_NAV.entries.ally, PILOT_NAV.entries.foe],
    ['ally entry to the clearing', PILOT_NAV.entries.ally, PILOT_NAV.entries.grove],
    ['foe entry to the clearing', PILOT_NAV.entries.foe, PILOT_NAV.entries.grove],
    ['the clearing back to the ally entry', PILOT_NAV.entries.grove, PILOT_NAV.entries.ally],
  ] as const;

  it.each(pairs)('reaches the endpoints exactly: %s', (_label, from, to) => {
    const path = findPath(PILOT_NAV, from, to)!;
    expect(path).not.toBeNull();
    expect(path.points[0]).toMatchObject({ x: from.x, z: from.z });
    expect(path.points[path.points.length - 1]).toMatchObject({ x: to.x, z: to.z });
    expect(path.length).toBeGreaterThanOrEqual(distance(from, to));
    expect(path.revision).toEqual(NAV_REVISION);
  });

  it('crosses the river on the deck at the deck height, never on the water', () => {
    const path = findPath(PILOT_NAV, PILOT_NAV.entries.ally, PILOT_NAV.entries.foe)!;
    expect(path.points.some((point) => point.layer === 'deck')).toBe(true);
    let onDeckSamples = 0;
    for (let along = 0; along <= path.length; along += 0.25) {
      const sample = samplePath(PILOT_NAV, path, along);
      expect(isWalkable(PILOT_NAV, sample, sample.layer)).toBe(true);
      if (sample.layer === 'deck') {
        onDeckSamples += 1;
        expect(sample.y).toBe(PILOT.bridgeHeight);
        expect(onDeck(PILOT_NAV, sample)).not.toBeNull();
      } else {
        expect(sample.y).toBe(PILOT_NAV.groundHeight(sample.x, sample.z));
      }
    }
    expect(onDeckSamples).toBeGreaterThan(20);
    const crossing = samplePath(PILOT_NAV, path, path.length / 2);
    expect(crossing.layer).toBe('deck');
    expect(signedDistance(crossing, PILOT_NAV.props.find((prop) => prop.kind === 'river')!.shape)).toBeLessThan(0);
  });

  it('never has a ground-layer sample on water, even though the river lies across the lane', () => {
    const water = PILOT_NAV.blockers.find((blocker) => blocker.kind === 'water')!;
    for (const [from, to] of [[PILOT_NAV.entries.ally, PILOT_NAV.entries.foe], [PILOT_NAV.entries.foe, PILOT_NAV.entries.ally]] as const) {
      const path = findPath(PILOT_NAV, from, to)!;
      for (let along = 0; along <= path.length; along += 0.25) {
        const sample = samplePath(PILOT_NAV, path, along);
        if (sample.layer === 'ground') expect(signedDistance(sample, water.shape)).toBeGreaterThanOrEqual(ACTOR_CLEARANCE);
      }
    }
  });

  it('goes between the two rocks in the lane and keeps the actor clear of both', () => {
    const path = findPath(PILOT_NAV, PILOT_NAV.entries.ally, PILOT_NAV.entries.foe)!;
    expectClearOfCircles(PILOT_NAV, path);
    for (const [a, b] of segmentsOf(path)) expect(segmentWalkable(PILOT_NAV, a, b, a.layer)).toBe(true);
  });

  it('gives the same path for the same request and caches it', () => {
    const first = findPath(PILOT_NAV, PILOT_NAV.entries.ally, PILOT_NAV.entries.foe);
    expect(findPath(PILOT_NAV, PILOT_NAV.entries.ally, PILOT_NAV.entries.foe)).toBe(first);
    const again = findPath({ ...PILOT_NAV }, PILOT_NAV.entries.ally, PILOT_NAV.entries.foe);
    expect(again).toEqual(first);
  });

  it('returns null for an endpoint inside a rock, in the river or off the map', () => {
    const rockShape = PILOT_NAV.blockers.find((blocker) => blocker.kind === 'rock')!.shape as { x: number; z: number };
    expect(findPath(PILOT_NAV, PILOT_NAV.entries.ally, rockShape)).toBeNull();
    expect(findPath(PILOT_NAV, PILOT.river[1]!, PILOT_NAV.entries.foe)).toBeNull();
    expect(findPath(PILOT_NAV, PILOT_NAV.entries.ally, { x: 500, z: 500 })).toBeNull();
  });
});

describe('findPath on small hand-built maps', () => {
  it('passes a gap exactly wide enough for the clearance and refuses one that is too narrow', () => {
    const wide = testNav([corridor([[0, 0], [20, 0]], 5)], [rock('a', 10, 3, 2), rock('b', 10, -3, 2)]);
    expect(2 * 3 - 2 * 2).toBeGreaterThan(2 * wide.clearance);
    const through = findPath(wide, { x: 0, z: 0 }, { x: 20, z: 0 })!;
    expect(through).not.toBeNull();
    expectClearOfCircles(wide, through);
    const narrow = testNav([corridor([[0, 0], [20, 0]], 5)], [rock('a', 10, 2.6, 2), rock('b', 10, -2.6, 2)]);
    expect(2 * 2.6 - 2 * 2).toBeLessThan(2 * narrow.clearance);
    expect(findPath(narrow, { x: 0, z: 0 }, { x: 20, z: 0 })).toBeNull();
  });

  it('detours around a rock instead of passing through it', () => {
    const config = testNav([corridor([[0, 0], [20, 0]], 6)], [rock('mid', 10, 0, 1.5)]);
    const path = findPath(config, { x: 0, z: 0 }, { x: 20, z: 0 })!;
    expect(path.length).toBeGreaterThan(20);
    expectClearOfCircles(config, path);
  });

  it('does not cut the corner of an L-shaped corridor', () => {
    const config = testNav([corridor([[0, 0], [20, 0], [20, 20]], 2.5)]);
    const path = findPath(config, { x: 0, z: 0 }, { x: 20, z: 20 })!;
    expect(path.points.length).toBeGreaterThan(2);
    for (const [a, b] of segmentsOf(path)) {
      const steps = Math.ceil(distance(a, b) / 0.02);
      for (let step = 0; step <= steps; step += 1) {
        const t = step / steps;
        expect(isWalkable(config, { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, 'ground')).toBe(true);
      }
    }
    expect(distance({ x: 0, z: 0 }, { x: 20, z: 20 })).toBeLessThan(path.length);
  });

  it('finds no route when a wall cuts the surface, and when the budget is a dead end', () => {
    const walled = testNav([corridor([[0, 0], [20, 0]], 3)], [rock('wall-a', 10, 0, 2.5), rock('wall-b', 10, 2, 2.5), rock('wall-c', 10, -2, 2.5)]);
    expect(findPath(walled, { x: 0, z: 0 }, { x: 20, z: 0 })).toBeNull();
    const islands = testNav([corridor([[0, 0], [5, 0]], 3), corridor([[30, 0], [35, 0]], 3)]);
    expect(findPath(islands, { x: 0, z: 0 }, { x: 35, z: 0 })).toBeNull();
  });

  it('takes a deck over water and returns to the ground, and refuses without the deck', () => {
    const surfaces = [corridor([[-20, 0], [20, 0]], 3)];
    const water: Blocker = { id: 'water', kind: 'water', shape: band([[0, -30], [0, 30]], 4) };
    const deck = { id: 'd', center: { x: 0, z: 0 }, tangent: { x: 1, z: 0 }, length: 14, halfWidth: 2.6, height: 0.8 };
    expect(findPath(testNav(surfaces, [water]), { x: -15, z: 0 }, { x: 15, z: 0 })).toBeNull();
    const bridged = testNav(surfaces, [water], { decks: [deck] });
    const path = findPath(bridged, { x: -15, z: 0 }, { x: 15, z: 0 })!;
    expect(path.points.some((point) => point.layer === 'deck')).toBe(true);
    expect(surfaceY(bridged, { x: 0, z: 0, layer: 'deck' })).toBe(0.8);
    expect(deckLocal(deck, { x: 3, z: 1 })).toEqual({ along: 3, across: 1 });
  });
});

describe('samplePath', () => {
  const config = testNav([corridor([[0, 0], [20, 0], [20, 20]], 3)]);
  const path = findPath(config, { x: 0, z: 0 }, { x: 20, z: 20 })!;

  it('moves a steady distance per step around corners, because it follows arc length', () => {
    const step = 1.5;
    let last = samplePath(config, path, 0);
    for (let along = step; along < path.length - step; along += step) {
      const next = samplePath(config, path, along);
      expect(distance(last, next)).toBeLessThanOrEqual(step + 1e-9);
      expect(distance(last, next)).toBeGreaterThan(step * 0.6);
      last = next;
    }
  });

  it('clamps to the ends and reports a heading', () => {
    expect(samplePath(config, path, -5)).toMatchObject({ x: 0, z: 0 });
    expect(samplePath(config, path, path.length + 5)).toMatchObject({ x: 20, z: 20 });
    const first = samplePath(config, path, 0.5);
    expect(Math.hypot(first.heading.x, first.heading.z)).toBeCloseTo(1);
  });

  it('keeps hover height a visual offset: the sampled y is the surface, never a way to cross blocked ground', () => {
    const hovering = { ...config, groundHeight: () => 1.1 };
    expect(samplePath(hovering, path, 3).y).toBe(1.1);
    expect(isWalkable(hovering, { x: 10, z: 8 }, 'ground')).toBe(false);
  });

  it('handles a path with a single point', () => {
    const still = findPath(config, { x: 1, z: 0 }, { x: 1, z: 0 })!;
    expect(samplePath(config, still, 4)).toMatchObject({ x: 1, z: 0 });
    const lonely = samplePath(config, { points: [{ x: 2, z: 0, layer: 'ground' }], length: 0, revision: config.revision }, 1);
    expect(lonely).toMatchObject({ x: 2, z: 0 });
  });
});

describe('shapes', () => {
  it('measures signed distance to circles and bands', () => {
    expect(signedDistance({ x: 3, z: 0 }, circle(0, 0, 1))).toBe(2);
    expect(signedDistance({ x: 0, z: 0 }, circle(0, 0, 1))).toBe(-1);
    expect(signedDistance({ x: 5, z: 2 }, band([[0, 0], [10, 0]], 1))).toBe(1);
  });
});
