// SPECTER-SPIKE-ONLY: T09 actor (FP-44). A hybrid actor: an approved sprite on a camera-facing plane, never a 3D character.
import { BoxGeometry, CylinderGeometry, DoubleSide, Group, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, Quaternion, RingGeometry, Vector3 } from 'three';
import type { Texture } from 'three';
import { BACK, RIGHT, UP } from '../blockoutCamera.ts';
import { pivotOffset } from './actorSpec.ts';
import type { ActorSpec } from './actorSpec.ts';
import { visualPose } from './actorMotion.ts';
import type { FrameSpecter, FrameTask } from '../../../arena/frame/sceneFrame.ts';

export const ENTITY_COLORS = { specter: 0xe0c060, task: 0x9aa4ff } as const;
export const SELECTION_COLOR = 0xffffff;
/** Placeholder shapes stand this high above the ground, as the FP-43 markers did. */
const PLACEHOLDER_HOVER = { specter: 1.1, task: 0.5 } as const;
/** The sprite plane sits this far toward the camera, so the transparent strip below its anchor does not dip into rising ground. */
export const DEPTH_BIAS = 0.4;
const RING_LIFT = 0.05;

/** The plane faces the camera exactly: local x is screen right, local y screen up, local z the view axis. */
export const CAMERA_FACING = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3(RIGHT.x, RIGHT.y, RIGHT.z), new Vector3(UP.x, UP.y, UP.z), new Vector3(BACK.x, BACK.y, BACK.z)));

export type ActorMotion = FrameSpecter['motion'] | FrameTask['motion'];

export type Actor = {
  spec: ActorSpec;
  /** The logical ground root. Route motion sets its position and nothing else does. */
  root: Group;
  /** Idle bob, squash and the minion flip live here. Its origin is the sprite's anchor. */
  visual: Group;
  /** Documented anchors, children of the root: they do not follow the bob. Head positions are the top of the sprite box along screen up. */
  anchors: { head: Object3D };
  ring: Mesh;
  /** True while a labelled placeholder is drawn instead of art. */
  placeholder: () => boolean;
  setArt: (texture: Texture | null) => void;
  setSelected: (selected: boolean) => void;
  /** Mirrors a minion inside its visual layer. A Specter is never mirrored. */
  setFlipped: (flipped: boolean) => void;
  pose: (motion: ActorMotion, nowMs: number, animate: boolean) => void;
  dispose: () => void;
};

function placeholderMesh(spec: ActorSpec): Mesh {
  const geometry = spec.kind === 'specter' ? new CylinderGeometry(0.7, 0.7, 2.2, 10) : new BoxGeometry(1, 1, 1);
  const mesh = new Mesh(geometry, new MeshStandardMaterial({ color: ENTITY_COLORS[spec.kind], flatShading: true }));
  mesh.position.y = PLACEHOLDER_HOVER[spec.kind];
  mesh.name = 'placeholder';
  return mesh;
}

function spritePlane(spec: ActorSpec, texture: Texture): Mesh {
  const geometry = new PlaneGeometry(spec.size, spec.size);
  const offset = pivotOffset(spec.anchor, spec.size);
  geometry.translate(offset.x, offset.y, 0);
  const material = new MeshBasicMaterial({ map: texture, transparent: true, premultipliedAlpha: true, depthWrite: false, depthTest: true, side: DoubleSide, toneMapped: false });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'sprite';
  mesh.position.z = DEPTH_BIAS;
  return mesh;
}

export function createActor(spec: ActorSpec): Actor {
  const root = new Group();
  root.name = `actor:${spec.id}`;
  root.userData.entityId = spec.id;
  const visual = new Group();
  visual.name = 'visual';
  visual.quaternion.copy(CAMERA_FACING);
  const head = new Object3D();
  head.name = 'anchor-head';
  const reach = spec.size * spec.anchor[1];
  head.position.set(UP.x * reach, UP.y * reach, UP.z * reach);
  const ring = new Mesh(new RingGeometry(spec.size * 0.3, spec.size * 0.36, 32), new MeshBasicMaterial({ color: SELECTION_COLOR, side: DoubleSide, depthTest: false, transparent: true }));
  ring.name = 'selection';
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = RING_LIFT;
  ring.renderOrder = -1;
  ring.visible = false;
  root.add(ring, visual, head);

  let shown: Mesh | null = null;
  const show = (mesh: Mesh) => {
    if (shown !== null) {
      visual.remove(shown);
      root.remove(shown);
      shown.geometry.dispose();
      (shown.material as MeshBasicMaterial).dispose();
    }
    shown = mesh;
  };
  const standIn = placeholderMesh(spec);
  root.add(standIn);
  show(standIn);
  let isPlaceholder = true;

  return {
    spec,
    root,
    visual,
    anchors: { head },
    ring,
    placeholder: () => isPlaceholder,
    setArt(texture) {
      if (texture === null) {
        if (isPlaceholder) return;
        const stand = placeholderMesh(spec);
        root.add(stand);
        show(stand);
        isPlaceholder = true;
        return;
      }
      const sprite = spritePlane(spec, texture);
      visual.add(sprite);
      show(sprite);
      isPlaceholder = false;
    },
    setSelected(selected) {
      ring.visible = selected;
    },
    setFlipped(flipped) {
      visual.scale.x = flipped ? -Math.abs(visual.scale.x) : Math.abs(visual.scale.x);
    },
    pose(motion, nowMs, animate) {
      const next = visualPose(motion, nowMs, spec.idleMs, spec.size, animate);
      const flipped = visual.scale.x < 0;
      visual.position.y = next.lift;
      visual.scale.set(flipped ? -next.scaleX : next.scaleX, next.scaleY, 1);
    },
    dispose() {
      (ring.material as MeshBasicMaterial).dispose();
      ring.geometry.dispose();
      shown?.geometry.dispose();
      (shown?.material as MeshBasicMaterial | undefined)?.dispose();
    },
  };
}
