// SPECTER-SPIKE-ONLY: T08 test helpers (FP-43). Small hand-built nav configs for the search tests.
import { NAV_CELL } from './pilotNav.ts';
import type { Blocker, NavConfig, Shape, WalkableSurface } from './navTypes.ts';

export const circle = (x: number, z: number, r: number): Shape => ({ kind: 'circle', x, z, r });
export const band = (points: readonly [number, number][], halfWidth: number): Shape => ({ kind: 'band', points: points.map(([x, z]) => ({ x, z })), halfWidth });
export const rock = (id: string, x: number, z: number, r: number): Blocker => ({ id, kind: 'rock', shape: circle(x, z, r) });

export function testNav(surfaces: readonly WalkableSurface[], blockers: readonly Blocker[] = [], overrides: Partial<NavConfig> = {}): NavConfig {
  return {
    revision: { routes: 1, obstacles: 1 },
    clearance: 0.8,
    cell: NAV_CELL,
    surfaces,
    blockers,
    props: [],
    decks: [],
    clickShapes: { specter: 0.9, task: 0.8 },
    entries: { ally: { x: 0, z: 0 }, foe: { x: 20, z: 0 }, grove: { x: 10, z: 0 } },
    groundHeight: () => 0,
    ...overrides,
  };
}

export const corridor = (points: readonly [number, number][], halfWidth: number): WalkableSurface => ({ id: 'corridor', shape: band(points, halfWidth) });
