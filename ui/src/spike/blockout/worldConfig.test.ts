import { describe, expect, it } from 'vitest';
import { ARENA_LAYOUT } from '../../arena/mapLayout.ts';
import {
  BRIDGE_LENGTH,
  BRIDGE_TANGENT,
  distanceToPolyline,
  distanceToSegment,
  laneTangent,
  MARKERS,
  normalizedToWorld,
  PILOT,
  surfaceHeight,
  WORLD_DEPTH,
  WORLD_WIDTH,
  worldToNormalized,
} from './worldConfig.ts';

describe('world mapping', () => {
  it('is 100 units wide and 100 * 941 / 1672 deep', () => {
    expect(WORLD_WIDTH).toBe(100);
    expect(WORLD_DEPTH).toBeCloseTo(56.28, 2);
  });

  it('maps the map corners and centre to the world rectangle', () => {
    expect(normalizedToWorld({ x: 0, y: 0 })).toEqual({ x: -50, z: -WORLD_DEPTH / 2 });
    expect(normalizedToWorld({ x: 1, y: 1 })).toEqual({ x: 50, z: WORLD_DEPTH / 2 });
    expect(normalizedToWorld({ x: 0.5, y: 0.5 })).toEqual({ x: 0, z: 0 });
  });

  it('round-trips normalized to world and back for every layout anchor', () => {
    const anchors = [ARENA_LAYOUT.alliedBase, ARENA_LAYOUT.farBase, ...ARENA_LAYOUT.paths.flatMap((path) => path.points), ...ARENA_LAYOUT.crossings, ...ARENA_LAYOUT.clearings];
    for (const anchor of anchors) {
      const back = worldToNormalized(normalizedToWorld(anchor));
      expect(back.x).toBeCloseTo(anchor.x, 12);
      expect(back.y).toBeCloseTo(anchor.y, 12);
    }
  });
});

describe('pilot slice', () => {
  it('builds the lane from the middle path and puts the bridge on the central crossing', () => {
    expect(PILOT.lane).toHaveLength(ARENA_LAYOUT.paths[1].points.length);
    expect(PILOT.bridgeCenter).toEqual(normalizedToWorld(ARENA_LAYOUT.crossings[1]));
    expect(PILOT.lane).toContainEqual(PILOT.bridgeCenter);
  });

  it('runs the river through all three crossings and across the whole map', () => {
    for (const crossing of ARENA_LAYOUT.crossings) expect(distanceToPolyline(normalizedToWorld(crossing), PILOT.river)).toBeCloseTo(0, 9);
    expect(PILOT.river[0]!.z).toBeCloseTo(-WORLD_DEPTH / 2, 9);
    expect(PILOT.river[PILOT.river.length - 1]!.z).toBeCloseTo(WORLD_DEPTH / 2, 9);
  });

  it('branches off the lane to the east clearing', () => {
    expect(PILOT.lane).toContainEqual(PILOT.branch[0]);
    expect(PILOT.branch[1]).toEqual(PILOT.clearing);
  });

  it('sinks the ground along the river and leaves land flat', () => {
    expect(surfaceHeight(PILOT.bridgeCenter.x, PILOT.bridgeCenter.z)).toBeCloseTo(-PILOT.riverDepth, 9);
    expect(surfaceHeight(PILOT.lane[0]!.x, PILOT.lane[0]!.z)).toBe(0);
    const bank = surfaceHeight(PILOT.bridgeCenter.x + 4.5, PILOT.bridgeCenter.z);
    expect(bank).toBeLessThan(0);
    expect(bank).toBeGreaterThan(-PILOT.riverDepth);
  });

  it('places four fixture markers: two entries and a pair straddling the bridge', () => {
    expect(MARKERS.map((marker) => marker.kind)).toEqual(['ally-entry', 'foe-entry', 'encounter-ally', 'encounter-foe']);
    const [allyEntry, foeEntry, ally, foe] = MARKERS;
    expect(allyEntry).toMatchObject(PILOT.lane[0]!);
    expect(foeEntry).toMatchObject(PILOT.lane[PILOT.lane.length - 1]!);
    expect((ally!.x + foe!.x) / 2).toBeCloseTo(PILOT.bridgeCenter.x, 9);
    expect((ally!.z + foe!.z) / 2).toBeCloseTo(PILOT.bridgeCenter.z, 9);
    expect(Math.hypot(foe!.x - ally!.x, foe!.z - ally!.z)).toBeCloseTo(BRIDGE_LENGTH + 4, 9);
    expect(Math.hypot(BRIDGE_TANGENT.x, BRIDGE_TANGENT.z)).toBeCloseTo(1, 9);
  });
});

describe('geometry helpers', () => {
  it('measures distance to a segment, its endpoints and a degenerate segment', () => {
    const a = { x: 0, z: 0 };
    const b = { x: 10, z: 0 };
    expect(distanceToSegment({ x: 5, z: 3 }, a, b)).toBe(3);
    expect(distanceToSegment({ x: -4, z: 3 }, a, b)).toBe(5);
    expect(distanceToSegment({ x: 3, z: 4 }, a, a)).toBe(5);
    expect(distanceToPolyline({ x: 5, z: 2 }, [a, b, { x: 10, z: 10 }])).toBe(2);
  });

  it('uses one-sided tangents at the ends of a polyline', () => {
    const line = [{ x: 0, z: 0 }, { x: 3, z: 4 }];
    expect(laneTangent(line, 0)).toEqual({ x: 0.6, z: 0.8 });
    expect(laneTangent(line, 1)).toEqual({ x: 0.6, z: 0.8 });
    expect(laneTangent([{ x: 1, z: 1 }], 0)).toEqual({ x: 0, z: 0 });
  });
});
