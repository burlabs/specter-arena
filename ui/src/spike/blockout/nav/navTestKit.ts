// SPECTER-SPIKE-ONLY: T08 test helpers (FP-43). Small hand-built nav configs for the search tests.
import { sampleFrame } from '../../../../test-support/arena-frame.ts';
import type { ArenaSceneFrame, FrameSpecter, FrameTask } from '../../../arena/frame/sceneFrame.ts';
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


export type TaskSpec = { taskId: string; engagedBy?: readonly string[]; placed?: boolean };

/** A real frame (built the way the Arena builds it) with its Bots and tasks replaced by the given ids. `engagedBy` makes the pairs. */
export function frameOf(botIds: readonly string[], tasks: readonly TaskSpec[], overrides: Partial<ArenaSceneFrame> = {}): ArenaSceneFrame {
  const base = sampleFrame();
  const bot = base.specters[0]!;
  const task = base.tasks[0]!;
  const specters: FrameSpecter[] = botIds.map((bindingId) => ({
    ...bot,
    bindingId,
    placement: { x: 0.5, y: 0.5 },
    engagedTaskIds: tasks.filter((spec) => spec.engagedBy?.includes(bindingId)).map((spec) => spec.taskId),
  }));
  const frameTasks: FrameTask[] = tasks.map((spec) => ({ ...task, taskId: spec.taskId, engagedBy: spec.engagedBy ?? [], placement: spec.placed === false ? null : { x: 0.5, y: 0.5 } }));
  return { ...base, specters, tasks: frameTasks, ...overrides };
}

export const botIds = (count: number) => Array.from({ length: count }, (_, index) => `bnd_${String(index + 1).padStart(3, '0')}`);
export const taskSpecs = (count: number, engagedBy: (index: number) => readonly string[] = () => []): TaskSpec[] =>
  Array.from({ length: count }, (_, index) => ({ taskId: `tsk_${String(index + 1).padStart(3, '0')}`, engagedBy: engagedBy(index) }));
