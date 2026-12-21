// SPECTER-SPIKE-ONLY: T08 navigator (FP-43). Keeps slot memory and walking state between frames; reads a frame, writes nothing back.
import type { ArenaSceneFrame } from '../../../arena/frame/sceneFrame.ts';
import { surfaceY } from './geometry.ts';
import type { NavConfig, NavPoint } from './navTypes.ts';
import { assignSlots } from './assignment.ts';
import type { Assignment, Seat } from './assignment.ts';
import { findPath, samplePath } from './pathfinder.ts';
import type { PathSample, PlannedPath } from './pathfinder.ts';

/** Units per second. A proposed presentation choice. */
export const WALK_SPEED = 9;

export type Pose = PathSample & { arrived: boolean };

type Walker = { slotId: string; path: PlannedPath | null; startMs: number; rest: NavPoint };

const GROUND = (config: NavConfig, point: { x: number; z: number }): PathSample => {
  const at: NavPoint = { x: point.x, z: point.z, layer: 'ground' };
  return { ...at, y: surfaceY(config, at), heading: { x: 1, z: 0 } };
};

export type Navigator = ReturnType<typeof createNavigator>;

/**
 * Walking is decoration. A walker moves only when its seat changes (a newcomer, or a slot that stopped being valid), along a path that
 * was searched on the walkable surface. Nothing here delays or alters task data, XP or selection: those are read from the frame.
 */
export function createNavigator(config: NavConfig) {
  let assignment: Assignment | undefined;
  const walkers = new Map<string, Walker>();

  const poseOf = (id: string, nowMs: number): Pose | null => {
    const walker = walkers.get(id);
    if (walker === undefined) return null;
    if (walker.path === null) return { ...GROUND(config, walker.rest), arrived: true };
    const along = ((nowMs - walker.startMs) / 1000) * WALK_SPEED;
    const sample = samplePath(config, walker.path, along);
    return { ...sample, arrived: along >= walker.path.length };
  };

  const start = (seat: Seat, from: NavPoint | null, nowMs: number): Walker => {
    const path = from === null ? null : findPath(config, from, seat.point);
    return { slotId: seat.slotId, path, startMs: nowMs, rest: { ...seat.point, layer: 'ground' } };
  };

  return {
    /** Seats the frame's actors and starts or cancels walks. `animate` false (reduced motion, hidden tab) seats everyone at once. */
    update(frame: ArenaSceneFrame, nowMs: number, animate: boolean): Assignment {
      const first = assignment === undefined;
      const next = assignSlots(config, frame, assignment);
      for (const id of [...walkers.keys()]) if (!next.seats.has(id)) walkers.delete(id);
      for (const seat of next.seats.values()) {
        const walker = walkers.get(seat.id);
        if (walker !== undefined && walker.slotId === seat.slotId) continue;
        const entry = seat.kind === 'specter' ? config.entries.ally : config.entries.foe;
        const from = !animate || first ? null : walker === undefined ? { ...entry, layer: 'ground' as const } : (poseOf(seat.id, nowMs) ?? null);
        walkers.set(seat.id, start(seat, from, nowMs));
      }
      assignment = next;
      return next;
    },
    poses(nowMs: number): Map<string, Pose> {
      const out = new Map<string, Pose>();
      for (const id of walkers.keys()) out.set(id, poseOf(id, nowMs)!);
      return out;
    },
    /** True while any walker still has distance to cover. */
    moving(nowMs: number): boolean {
      return [...walkers.keys()].some((id) => poseOf(id, nowMs)?.arrived === false);
    },
    assignment: () => assignment,
    /** Forgets every seat and walk, as when the frame goes away. */
    reset(): void {
      assignment = undefined;
      walkers.clear();
    },
  };
}

