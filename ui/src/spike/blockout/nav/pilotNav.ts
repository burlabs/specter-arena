// SPECTER-SPIKE-ONLY: T08 pilot navigation data (FP-43), derived from the FP-39 world configuration. No coordinates are typed here.
import { BRIDGE_LENGTH, BRIDGE_TANGENT, PILOT, surfaceHeight } from '../worldConfig.ts';
import type { WorldPoint } from '../worldConfig.ts';
import { PILOT_TREES, treeBlocker, treeCanopyRadius } from '../props/treeConfig.ts';
import type { Blocker, NavConfig, VisualProp } from './navTypes.ts';

/** Bumped by hand whenever the route data or the obstacle data changes, so a cached path or a saved slot can be told apart. */
export const NAV_REVISION = { routes: 1, obstacles: 2 } as const;

/** Proposed presentation choices, not user requirements. */
export const ACTOR_CLEARANCE = 0.8;
export const NAV_CELL = 0.5;
const RAIL_THICKNESS = 0.4;
const ROCK_RADIUS = 1;
const ROCK_GAP = 2.8;
const CLICK_SHAPES = { specter: 0.9, task: 0.8 } as const;

const lerp = (a: WorldPoint, b: WorldPoint, t: number): WorldPoint => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });

function leftNormal(a: WorldPoint, b: WorldPoint): WorldPoint {
  const length = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  return { x: -(b.z - a.z) / length, z: (b.x - a.x) / length };
}

const beside = (at: WorldPoint, normal: WorldPoint, offset: number): WorldPoint => ({ x: at.x + normal.x * offset, z: at.z + normal.z * offset });

function buildObstacles(): { blockers: Blocker[]; props: VisualProp[] } {
  const riverShape = { kind: 'band', points: PILOT.river, halfWidth: PILOT.riverHalfWidth + PILOT.riverBank } as const;
  const laneMid = lerp(PILOT.lane[0]!, PILOT.lane[1]!, 0.5);
  const laneNormal = leftNormal(PILOT.lane[0]!, PILOT.lane[1]!);
  const rockOffset = ROCK_GAP / 2 + ROCK_RADIUS;
  const rocks = [1, -1].map((side, index) => ({ id: `rock-${index + 1}`, ...beside(laneMid, laneNormal, side * rockOffset) }));
  const trees = PILOT_TREES.map((tree) => ({ tree, trunk: treeBlocker(tree) }));
  return {
    blockers: [
      { id: 'river', kind: 'water', shape: riverShape },
      ...rocks.map((rock): Blocker => ({ id: rock.id, kind: 'rock', shape: { kind: 'circle', x: rock.x, z: rock.z, r: ROCK_RADIUS } })),
      ...trees.map(({ tree, trunk }): Blocker => ({ id: `${tree.id}-trunk`, kind: 'trunk', shape: { kind: 'circle', ...trunk } })),
    ],
    props: [
      { id: 'river-water', kind: 'river', blockerId: 'river', shape: { kind: 'band', points: PILOT.river, halfWidth: PILOT.riverHalfWidth } },
      ...rocks.map((rock): VisualProp => ({ id: `${rock.id}-bounds`, kind: 'rock', blockerId: rock.id, shape: { kind: 'circle', x: rock.x, z: rock.z, r: ROCK_RADIUS * 1.2 } })),
      ...trees.map(({ tree, trunk }): VisualProp => ({ id: `${tree.id}-canopy`, kind: 'canopy', blockerId: null, shape: { kind: 'circle', x: trunk.x, z: trunk.z, r: treeCanopyRadius(tree) } })),
    ],
  };
}

export const PILOT_NAV: NavConfig = {
  revision: NAV_REVISION,
  clearance: ACTOR_CLEARANCE,
  cell: NAV_CELL,
  surfaces: [
    { id: 'mid-lane', shape: { kind: 'band', points: PILOT.lane, halfWidth: PILOT.laneWidth / 2 } },
    { id: 'jungle-approach', shape: { kind: 'band', points: PILOT.branch, halfWidth: PILOT.branchWidth / 2 } },
    { id: 'east-clearing', shape: { kind: 'circle', x: PILOT.clearing.x, z: PILOT.clearing.z, r: PILOT.clearingRadius } },
  ],
  ...buildObstacles(),
  decks: [
    {
      id: 'central-bridge',
      center: PILOT.bridgeCenter,
      tangent: BRIDGE_TANGENT,
      length: BRIDGE_LENGTH,
      halfWidth: PILOT.laneWidth / 2 - RAIL_THICKNESS,
      height: PILOT.bridgeHeight,
    },
  ],
  clickShapes: CLICK_SHAPES,
  entries: { ally: PILOT.lane[0]!, foe: PILOT.lane[PILOT.lane.length - 1]!, grove: PILOT.clearing },
  groundHeight: surfaceHeight,
};
