// SPECTER-SPIKE-ONLY: the Arena's real entities as blockout markers (FP-42). Draws what the frame says and keeps nothing else.
import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import type { ArenaSceneFrame } from '../../arena/frame/sceneFrame.ts';
import { entityOfSelection } from '../../arena/frame/sceneFrame.ts';
import { disposeTree } from '../spikeRenderer.ts';
import { surfaceHeight, normalizedToWorld } from './worldConfig.ts';

export const ENTITY_COLORS = { specter: 0xe0c060, task: 0x9aa4ff, selected: 0xffffff } as const;

type Kind = 'specter' | 'task';
type Wanted = { id: string; kind: Kind; point: { x: number; y: number } };

const wantedOf = (frame: ArenaSceneFrame | null): Wanted[] =>
  frame === null
    ? []
    : [
        ...frame.specters.flatMap((specter): Wanted[] => (specter.placement === null ? [] : [{ id: specter.bindingId, kind: 'specter', point: specter.placement }])),
        ...frame.tasks.flatMap((task): Wanted[] => (task.placement === null ? [] : [{ id: task.taskId, kind: 'task', point: task.placement }])),
      ];

/** One marker per frame entity, in a group of its own under `world`. `sync` adds, moves and removes markers to match the frame. */
export function createEntityMarkers(world: Group) {
  const group = new Group();
  group.name = 'frame-entities';
  world.add(group);
  const meshes = new Map<string, Mesh>();
  return {
    meshes,
    sync(frame: ArenaSceneFrame | null): void {
      const wanted = wantedOf(frame);
      const keep = new Set(wanted.map((entity) => entity.id));
      for (const [id, mesh] of meshes) {
        if (keep.has(id)) continue;
        group.remove(mesh);
        disposeTree(mesh);
        meshes.delete(id);
      }
      const selected = frame === null ? null : entityOfSelection(frame.selection);
      for (const entity of wanted) {
        let mesh = meshes.get(entity.id);
        if (mesh === undefined) {
          const geometry = entity.kind === 'specter' ? new CylinderGeometry(0.7, 0.7, 2.2, 10) : new BoxGeometry(1, 1, 1);
          mesh = new Mesh(geometry, new MeshStandardMaterial({ color: ENTITY_COLORS[entity.kind], flatShading: true }));
          mesh.userData.entityId = entity.id;
          meshes.set(entity.id, mesh);
          group.add(mesh);
        }
        const world3 = normalizedToWorld(entity.point);
        mesh.position.set(world3.x, surfaceHeight(world3.x, world3.z) + (entity.kind === 'specter' ? 1.1 : 0.5), world3.z);
        (mesh.material as MeshStandardMaterial).color.setHex(entity.id === selected ? ENTITY_COLORS.selected : ENTITY_COLORS[entity.kind]);
      }
    },
  };
}
