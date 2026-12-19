// SPECTER-SPIKE-ONLY: T07 blockout world configuration (FP-39). Presentation convention, not telemetry.
import { ARENA_INTRINSIC, ARENA_LAYOUT } from '../../arena/mapLayout.ts';

/** Y is up; the ground is the X/Z plane. The world is 100 units wide and as deep as the painted map is tall. */
export const WORLD_WIDTH = 100;
export const WORLD_DEPTH = (WORLD_WIDTH * ARENA_INTRINSIC.height) / ARENA_INTRINSIC.width;

export type WorldPoint = { x: number; z: number };
export type MapUv = { x: number; y: number };

/** X = (u - 0.5) * width, Z = (v - 0.5) * depth. */
export const normalizedToWorld = (uv: MapUv): WorldPoint => ({ x: (uv.x - 0.5) * WORLD_WIDTH, z: (uv.y - 0.5) * WORLD_DEPTH });
export const worldToNormalized = (point: WorldPoint): MapUv => ({ x: point.x / WORLD_WIDTH + 0.5, y: point.z / WORLD_DEPTH + 0.5 });

const toWorld = (points: readonly MapUv[]): WorldPoint[] => points.map(normalizedToWorld);

const MID_LANE = ARENA_LAYOUT.paths[1].points;
const CROSSING = ARENA_LAYOUT.crossings[1];
const upper = ARENA_LAYOUT.crossings[0];
const lower = ARENA_LAYOUT.crossings[2];

/**
 * The painting carries no river geometry, so the river is the line through the three crossings, extended to the map's top and
 * bottom edges. A proposed presentation choice.
 */
const RIVER_SLOPE = (lower.y - upper.y) / (lower.x - upper.x);
const riverAt = (v: number): MapUv => ({ x: upper.x + (v - upper.y) / RIVER_SLOPE, y: v });

export const PILOT = {
  laneWidth: 6,
  branchWidth: 3.5,
  clearingRadius: 5,
  riverHalfWidth: 3,
  riverBank: 2,
  riverDepth: 1.2,
  bridgeHeight: 0.8,
  bridgeRailHeight: 0.6,
  lane: toWorld(MID_LANE),
  river: toWorld([riverAt(0), upper, CROSSING, lower, riverAt(1)]),
  bridgeCenter: normalizedToWorld(CROSSING),
  branch: toWorld([MID_LANE[3], ARENA_LAYOUT.clearings[1]]),
  clearing: normalizedToWorld(ARENA_LAYOUT.clearings[1]),
} as const;

export const MAX_SURFACE_Y = PILOT.bridgeHeight + PILOT.bridgeRailHeight;
export const MIN_SURFACE_Y = -PILOT.riverDepth;

export function distanceToSegment(p: WorldPoint, a: WorldPoint, b: WorldPoint): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const lengthSquared = dx * dx + dz * dz;
  const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / lengthSquared));
  return Math.hypot(p.x - (a.x + t * dx), p.z - (a.z + t * dz));
}

export function distanceToPolyline(p: WorldPoint, points: readonly WorldPoint[]): number {
  let best = Infinity;
  for (let index = 1; index < points.length; index += 1) best = Math.min(best, distanceToSegment(p, points[index - 1]!, points[index]!));
  return best;
}

const smoothstep = (edge0: number, edge1: number, value: number) => {
  const t = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

/** Ground height: 0 on land, sinking to -riverDepth along the river with a smooth bank. The bridge deck is separate geometry above it. */
export function surfaceHeight(x: number, z: number): number {
  const distance = distanceToPolyline({ x, z }, PILOT.river);
  return PILOT.riverDepth * (smoothstep(PILOT.riverHalfWidth, PILOT.riverHalfWidth + PILOT.riverBank, distance) - 1);
}

export function laneTangent(points: readonly WorldPoint[], index: number): WorldPoint {
  const before = points[Math.max(0, index - 1)]!;
  const after = points[Math.min(points.length - 1, index + 1)]!;
  const length = Math.hypot(after.x - before.x, after.z - before.z) || 1;
  return { x: (after.x - before.x) / length, z: (after.z - before.z) / length };
}

const BRIDGE_AT = MID_LANE.findIndex((point) => point.x === CROSSING.x && point.y === CROSSING.y);
export const BRIDGE_TANGENT = laneTangent(PILOT.lane, BRIDGE_AT);
export const BRIDGE_LENGTH = 2 * (PILOT.riverHalfWidth + PILOT.riverBank) + 4;
const ENCOUNTER_OFFSET = BRIDGE_LENGTH / 2 + 2;

export type MarkerKind = 'ally-entry' | 'foe-entry' | 'encounter-ally' | 'encounter-foe';
export type BlockoutMarker = WorldPoint & { id: string; kind: MarkerKind; label: string };

const offsetAlongBridge = (distance: number): WorldPoint => ({
  x: PILOT.bridgeCenter.x + BRIDGE_TANGENT.x * distance,
  z: PILOT.bridgeCenter.z + BRIDGE_TANGENT.z * distance,
});

/** Developer fixtures: not live entities, not Bots. */
export const MARKERS: readonly BlockoutMarker[] = [
  { id: 'ally-entry', kind: 'ally-entry', label: 'Allied entry', ...PILOT.lane[0]! },
  { id: 'foe-entry', kind: 'foe-entry', label: 'Opposing entry', ...PILOT.lane[PILOT.lane.length - 1]! },
  { id: 'encounter-ally', kind: 'encounter-ally', label: 'Encounter, allied side', ...offsetAlongBridge(-ENCOUNTER_OFFSET) },
  { id: 'encounter-foe', kind: 'encounter-foe', label: 'Encounter, opposing side', ...offsetAlongBridge(ENCOUNTER_OFFSET) },
];
