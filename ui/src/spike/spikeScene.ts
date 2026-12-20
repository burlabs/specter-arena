// SPECTER-SPIKE-ONLY: Three.js compatibility spike (FP-38).
import type { ArenaSceneFrame } from '../arena/frame/sceneFrame.ts';

/** One drawn marker: a frame entity on the spike's small ground plane. `id` is a Bot's `bindingId` or a task id. */
export type SpikeMarker = { id: string; kind: 'specter' | 'task'; x: number; z: number };

const GROUND_SPAN = 8;

/** The frame's map-normalised placements on the spike ground (X by 8 units, Z by the map's aspect). Entities with no placement are not drawn. */
export function markersOfFrame(frame: ArenaSceneFrame | null): SpikeMarker[] {
  if (frame === null) return [];
  const depth = (GROUND_SPAN * frame.map.height) / frame.map.width;
  const at = (id: string, kind: SpikeMarker['kind'], placement: { x: number; y: number } | null): SpikeMarker[] =>
    placement === null ? [] : [{ id, kind, x: (placement.x - 0.5) * GROUND_SPAN, z: (placement.y - 0.5) * depth }];
  return [...frame.specters.flatMap((specter) => at(specter.bindingId, 'specter', specter.placement)), ...frame.tasks.flatMap((task) => at(task.taskId, 'task', task.placement))];
}

/** Printed into the built panel so a spike bundle is recognisable (comments do not survive minification) and `check:fixtures` can refuse it. */
export const SPIKE_MARKER = 'SPECTER-SPIKE-ONLY';
export const SPIKE_FLAG_KEY = 'specter-arena:three-spike:v1';

export function parseSpikeFlag(raw: string | null): boolean {
  if (raw === null) return false;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return false;
    const { v, on } = value as { v?: unknown; on?: unknown };
    return v === 1 && on === true;
  } catch {
    return false;
  }
}

export function readSpikeFlag(): boolean {
  try {
    return parseSpikeFlag(window.localStorage.getItem(SPIKE_FLAG_KEY));
  } catch {
    return false;
  }
}
