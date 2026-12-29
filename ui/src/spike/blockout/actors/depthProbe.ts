// SPECTER-SPIKE-ONLY: T09 depth probe (FP-44). A dev-only opaque pillar in front of the first Bot, so a screenshot can show an actor behind a blocker.
import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { BACK, YAW_DEG } from '../blockoutCamera.ts';
import type { ActorAnchor } from './actorLayer.ts';

const WIDTH = 1;
const HEIGHT = 3.4;
const THICKNESS = 0.5;
const DISTANCE = 1.2;

export function createDepthProbe(world: Group) {
  const pillar = new Mesh(new BoxGeometry(WIDTH, HEIGHT, THICKNESS), new MeshStandardMaterial({ color: 0x6b5a99, flatShading: true }));
  pillar.name = 'depth-probe';
  pillar.rotation.y = (YAW_DEG * Math.PI) / 180;
  pillar.visible = false;
  world.add(pillar);
  const toward = Math.hypot(BACK.x, BACK.z);
  return {
    pillar,
    /** Stands the pillar toward the camera from the first Bot (by id), or hides it when there is none. */
    follow(anchors: readonly ActorAnchor[]): void {
      const first = anchors.filter((anchor) => anchor.kind === 'specter').sort((a, b) => (a.id < b.id ? -1 : 1))[0];
      pillar.visible = first !== undefined;
      if (first !== undefined) pillar.position.set(first.ground.x + (BACK.x / toward) * DISTANCE, first.ground.y + HEIGHT / 2, first.ground.z + (BACK.z / toward) * DISTANCE);
    },
  };
}
