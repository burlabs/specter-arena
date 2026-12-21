import { Box3, DoubleSide, Mesh, Raycaster, MeshBasicMaterial, PlaneGeometry, Texture, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { BACK, RIGHT, UP } from '../blockoutCamera.ts';
import { CAMERA_FACING, createActor, DEPTH_BIAS, PICK_LAYER } from './actor.ts';
import { HERO_PLANE_UNITS, taskSpec } from './actorSpec.ts';
import type { ActorSpec } from './actorSpec.ts';
import { sampleFrame } from '../../../../test-support/arena-frame.ts';

const reeve: ActorSpec = { id: 'bnd_reeve', kind: 'specter', artKey: 'hero-reeve-sprite', label: 'Reeve', size: HERO_PLANE_UNITS, anchor: [0.43519788, 0.90039062], idleMs: 1800, minion: null };
const sprite = (actor: ReturnType<typeof createActor>) => actor.visual.getObjectByName('sprite') as Mesh;
const world = (object: { updateWorldMatrix: (a: boolean, b: boolean) => void; getWorldPosition: (v: Vector3) => Vector3 }, to = new Vector3()) => {
  object.updateWorldMatrix(true, false);
  return object.getWorldPosition(to);
};

describe('createActor', () => {
  it('starts as a labelled placeholder with no sprite', () => {
    const actor = createActor(reeve, 0.9);
    expect(actor.placeholder()).toBe(true);
    expect(sprite(actor)).toBeUndefined();
    expect(actor.root.getObjectByName('placeholder')).toBeDefined();
    expect(actor.root.userData.entityId).toBe('bnd_reeve');
  });

  it('swaps the placeholder for the sprite', () => {
    const actor = createActor(reeve, 0.9);
    actor.setArt(new Texture());
    expect(actor.placeholder()).toBe(false);
    expect(actor.root.getObjectByName('placeholder')).toBeUndefined();
    expect(sprite(actor)).toBeDefined();
  });

  it('draws the sprite on an unlit, premultiplied, non-depth-writing plane so art colours and alpha are untouched', () => {
    const actor = createActor(reeve, 0.9);
    actor.setArt(new Texture());
    const material = sprite(actor).material as MeshBasicMaterial;
    expect(material).toBeInstanceOf(MeshBasicMaterial);
    expect(material.transparent).toBe(true);
    expect(material.premultipliedAlpha).toBe(true);
    expect(material.depthWrite).toBe(false);
    expect(material.depthTest).toBe(true);
    expect(material.toneMapped).toBe(false);
    expect(material.side).toBe(DoubleSide);
    expect(material.color.getHex()).toBe(0xffffff);
    expect(sprite(actor).geometry).toBeInstanceOf(PlaneGeometry);
  });

  it('faces the camera exactly: plane axes are the camera right, up and view axis', () => {
    const actor = createActor(reeve, 0.9);
    actor.setArt(new Texture());
    actor.root.updateWorldMatrix(true, true);
    const axis = (v: Vector3) => v.applyQuaternion(CAMERA_FACING);
    expect(axis(new Vector3(1, 0, 0)).distanceTo(new Vector3(RIGHT.x, RIGHT.y, RIGHT.z))).toBeLessThan(1e-9);
    expect(axis(new Vector3(0, 1, 0)).distanceTo(new Vector3(UP.x, UP.y, UP.z))).toBeLessThan(1e-9);
    expect(axis(new Vector3(0, 0, 1)).distanceTo(new Vector3(BACK.x, BACK.y, BACK.z))).toBeLessThan(1e-9);
    expect(actor.visual.quaternion.equals(CAMERA_FACING)).toBe(true);
    expect(sprite(actor).position.z).toBe(DEPTH_BIAS);
  });

  it('applies the anchor once, as the plane pivot: the anchor point of the image is the root origin', () => {
    const actor = createActor(reeve, 0.9);
    actor.setArt(new Texture());
    const box = new Box3().setFromObject(sprite(actor));
    expect(actor.visual.position.toArray()).toEqual([0, 0, 0]);
    const size = HERO_PLANE_UNITS;
    const geometry = sprite(actor).geometry;
    geometry.computeBoundingBox();
    const local = geometry.boundingBox!;
    expect(local.min.x).toBeCloseTo(-reeve.anchor[0] * size);
    expect(local.max.x).toBeCloseTo((1 - reeve.anchor[0]) * size);
    expect(local.max.y).toBeCloseTo(reeve.anchor[1] * size);
    expect(local.min.y).toBeCloseTo(-(1 - reeve.anchor[1]) * size);
    expect(box.isEmpty()).toBe(false);
  });

  it('keeps the ground anchor and head anchor still while the visual layer bobs, squashes and flips', () => {
    const actor = createActor(taskSpec(sampleFrame().tasks[0]!), 0.8);
    actor.setArt(new Texture());
    actor.root.position.set(5, 1, -3);
    const ground = world(actor.root).clone();
    const head = world(actor.anchors.head).clone();
    for (const [motion, now, flipped] of [['idle', 300, false], ['hit', 100, true], ['attack', 250, true]] as const) {
      actor.setFlipped(flipped);
      actor.pose(motion, now, true);
      expect(world(actor.root).distanceTo(ground)).toBe(0);
      expect(world(actor.anchors.head).distanceTo(head)).toBe(0);
    }
    expect(actor.visual.position.x).toBe(0);
    expect(actor.visual.position.z).toBe(0);
  });

  it('mirrors inside the visual layer only, and the pivot stays at the root', () => {
    const actor = createActor(taskSpec(sampleFrame().tasks[0]!), 0.8);
    actor.setArt(new Texture());
    actor.root.position.set(2, 0, 2);
    actor.setFlipped(true);
    actor.pose('idle', 0, true);
    expect(actor.visual.scale.x).toBeLessThan(0);
    expect(actor.root.scale.x).toBe(1);
    expect(world(actor.visual).distanceTo(new Vector3(2, actor.visual.position.y, 2))).toBe(0);
    actor.setFlipped(false);
    actor.pose('idle', 0, true);
    expect(actor.visual.scale.x).toBeGreaterThan(0);
  });

  it('returns to the rest pose when motion is off', () => {
    const actor = createActor(reeve, 0.9);
    actor.pose('attack', 200, true);
    actor.pose('attack', 200, false);
    expect(actor.visual.position.y).toBe(0);
    expect(actor.visual.scale.toArray()).toEqual([1, 1, 1]);
  });

  it('shows one selection treatment, the ground ring, never occluded', () => {
    const actor = createActor(reeve, 0.9);
    expect(actor.ring.visible).toBe(false);
    actor.setSelected(true);
    expect(actor.ring.visible).toBe(true);
    expect((actor.ring.material as MeshBasicMaterial).depthTest).toBe(false);
    expect(actor.root.children.filter((child) => child.name === 'selection')).toHaveLength(1);
    actor.setSelected(false);
    expect(actor.ring.visible).toBe(false);
  });

  it('puts the head anchor at the top of the sprite box, along screen up, from the anchor', () => {
    const actor = createActor(reeve, 0.9);
    const head = actor.anchors.head.position;
    const reach = reeve.size * reeve.anchor[1];
    expect(head.x).toBeCloseTo(UP.x * reach);
    expect(head.y).toBeCloseTo(UP.y * reach);
    expect(head.z).toBeCloseTo(UP.z * reach);
  });

  it('disposes without throwing in either state', () => {
    const actor = createActor(reeve, 0.9);
    actor.dispose();
    const other = createActor(reeve, 0.9);
    other.setArt(new Texture());
    other.dispose();
  });

  it('has one stable pick proxy on its own layer that the camera never draws, whatever the art, alpha or bob', () => {
    const actor = createActor(reeve, 0.9);
    const before = actor.proxy.position.clone();
    actor.setArt(new Texture());
    actor.pose('attack', 250, true);
    actor.setCondition({ unknown: true, defeated: false });
    expect(actor.proxy.position.equals(before)).toBe(true);
    expect(actor.proxy.layers.test(new Raycaster().layers)).toBe(false);
    expect(actor.proxy.layers.mask).toBe(1 << PICK_LAYER);
    expect(actor.proxy.userData.entityId).toBe('bnd_reeve');
    expect(actor.root.children.filter((child) => child.name === 'pick-proxy')).toHaveLength(1);
  });

  it('is hit by a ray through its body and missed beside it, on the pick layer only', () => {
    const actor = createActor(reeve, 0.9);
    actor.setArt(new Texture());
    actor.root.position.set(0, 0, 0);
    actor.root.updateMatrixWorld(true);
    const ray = new Raycaster();
    ray.layers.set(PICK_LAYER);
    const through = (across: number, up: number) => {
      const origin = new Vector3(RIGHT.x * across + UP.x * up + BACK.x * 20, RIGHT.y * across + UP.y * up + BACK.y * 20, RIGHT.z * across + UP.z * up + BACK.z * 20);
      ray.set(origin, new Vector3(-BACK.x, -BACK.y, -BACK.z));
      return ray.intersectObject(actor.root, true).map((hit) => hit.object.userData.entityId);
    };
    const effect = new Mesh(new PlaneGeometry(20, 20), new MeshBasicMaterial({ transparent: true, opacity: 0.1 }));
    effect.quaternion.copy(CAMERA_FACING);
    effect.position.set(BACK.x * 3, BACK.y * 3 + 1, BACK.z * 3);
    actor.root.add(effect);
    actor.root.updateMatrixWorld(true);
    expect(through(0, 1)).toEqual(['bnd_reeve']);
    expect(through(2, 1)).toEqual([]);
    expect(through(0, 5)).toEqual([]);
    ray.layers.set(0);
    expect(ray.intersectObject(actor.root, true).map((hit) => hit.object.name)).not.toContain('pick-proxy');
  });

  it('dims an unknown Bot and a defeated minion and tilts the defeated one without touching the camera facing', () => {
    const actor = createActor(taskSpec(sampleFrame().tasks[0]!), 0.8);
    actor.setCondition({ unknown: false, defeated: true });
    actor.setArt(new Texture());
    const material = sprite(actor).material as MeshBasicMaterial;
    expect(material.opacity).toBe(0.8);
    expect(sprite(actor).rotation.z).toBeLessThan(0);
    expect(actor.visual.quaternion.equals(CAMERA_FACING)).toBe(true);
    actor.setCondition({ unknown: true, defeated: false });
    expect(material.opacity).toBe(0.85);
    expect(sprite(actor).rotation.z).toBe(0);
    actor.setCondition({ unknown: false, defeated: false });
    expect(material.opacity).toBe(1);
  });
});
