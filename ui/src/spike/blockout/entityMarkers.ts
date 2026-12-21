// SPECTER-SPIKE-ONLY: the Arena's real entities as blockout markers (FP-42, seated on routes by FP-43). Draws what the navigator says and keeps nothing else.
import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import type { ArenaSceneFrame } from '../../arena/frame/sceneFrame.ts';
import { entityOfSelection } from '../../arena/frame/sceneFrame.ts';
import { disposeTree } from '../spikeRenderer.ts';
import { createNavigator } from './nav/navigator.ts';
import type { Navigator } from './nav/navigator.ts';
import { PILOT_NAV } from './nav/pilotNav.ts';

export const ENTITY_COLORS = { specter: 0xe0c060, task: 0x9aa4ff, selected: 0xffffff } as const;

/** Visual lift above the walkable surface, so a marker stands on the ground. It never lets an actor cross blocked terrain. */
const HOVER = { specter: 1.1, task: 0.5 } as const;

/** One marker per seated frame entity, in a group of its own under `world`. Entities with no seat (pools full) have no marker and stay in the lists. */
export function createEntityMarkers(world: Group, navigator: Navigator = createNavigator(PILOT_NAV)) {
  const group = new Group();
  group.name = 'frame-entities';
  world.add(group);
  const meshes = new Map<string, Mesh>();
  let selected: string | null = null;

  const place = (nowMs: number): boolean => {
    const assignment = navigator.assignment();
    const poses = navigator.poses(nowMs);
    for (const [id, mesh] of meshes) {
      if (poses.has(id)) continue;
      group.remove(mesh);
      disposeTree(mesh);
      meshes.delete(id);
    }
    for (const [id, pose] of poses) {
      const kind = assignment?.seats.get(id)?.kind ?? 'task';
      let mesh = meshes.get(id);
      if (mesh === undefined) {
        const geometry = kind === 'specter' ? new CylinderGeometry(0.7, 0.7, 2.2, 10) : new BoxGeometry(1, 1, 1);
        mesh = new Mesh(geometry, new MeshStandardMaterial({ color: ENTITY_COLORS[kind], flatShading: true }));
        mesh.userData.entityId = id;
        meshes.set(id, mesh);
        group.add(mesh);
      }
      mesh.position.set(pose.x, pose.y + HOVER[kind], pose.z);
      (mesh.material as MeshStandardMaterial).color.setHex(id === selected ? ENTITY_COLORS.selected : ENTITY_COLORS[kind]);
    }
    return navigator.moving(nowMs);
  };

  return {
    meshes,
    navigator,
    /** Seats the frame's entities and draws them. Returns true while any marker is still walking. */
    sync(frame: ArenaSceneFrame | null, nowMs = 0): boolean {
      if (frame === null) navigator.reset();
      else navigator.update(frame, nowMs, frame.animate);
      selected = frame === null ? null : entityOfSelection(frame.selection);
      return place(nowMs);
    },
    /** Moves walking markers to where `nowMs` puts them. Returns true while any is still walking. */
    tick: place,
  };
}
