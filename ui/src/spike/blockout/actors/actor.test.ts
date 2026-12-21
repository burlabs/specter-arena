import { Box3, DoubleSide, Mesh, MeshBasicMaterial, PlaneGeometry, Texture, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { BACK, RIGHT, UP } from '../blockoutCamera.ts';
import { CAMERA_FACING, createActor, DEPTH_BIAS } from './actor.ts';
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
    const actor = createActor(reeve);
    expect(actor.placeholder()).toBe(true);
    expect(sprite(actor)).toBeUndefined();
    expect(actor.root.getObjectByName('placeholder')).toBeDefined();
    expect(actor.root.userData.entityId).toBe('bnd_reeve');
  });

  it('swaps to the sprite once and back to the placeholder once', () => {
    const actor = createActor(reeve);
    actor.setArt(new Texture());
    expect(actor.placeholder()).toBe(false);
    expect(actor.root.getObjectByName('placeholder')).toBeUndefined();
    expect(actor.root.children.filter((child) => child.name === 'placeholder')).toHaveLength(0);
    actor.setArt(null);
    expect(actor.placeholder()).toBe(true);
    expect(sprite(actor)).toBeUndefined();
    actor.setArt(null);
    expect(actor.root.getObjectByName('placeholder')).toBeDefined();
  });

  it('draws the sprite on an unlit, premultiplied, non-depth-writing plane so art colours and alpha are untouched', () => {
    const actor = createActor(reeve);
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
    const actor = createActor(reeve);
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
    const actor = createActor(reeve);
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
    const actor = createActor(taskSpec(sampleFrame().tasks[0]!));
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
    const actor = createActor(taskSpec(sampleFrame().tasks[0]!));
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
    const actor = createActor(reeve);
    actor.pose('attack', 200, true);
    actor.pose('attack', 200, false);
    expect(actor.visual.position.y).toBe(0);
    expect(actor.visual.scale.toArray()).toEqual([1, 1, 1]);
  });

  it('shows one selection treatment, the ground ring, never occluded', () => {
    const actor = createActor(reeve);
    expect(actor.ring.visible).toBe(false);
    actor.setSelected(true);
    expect(actor.ring.visible).toBe(true);
    expect((actor.ring.material as MeshBasicMaterial).depthTest).toBe(false);
    expect(actor.root.children.filter((child) => child.name === 'selection')).toHaveLength(1);
    actor.setSelected(false);
    expect(actor.ring.visible).toBe(false);
  });

  it('puts the head anchor at the top of the sprite box, along screen up, from the anchor', () => {
    const actor = createActor(reeve);
    const head = actor.anchors.head.position;
    const reach = reeve.size * reeve.anchor[1];
    expect(head.x).toBeCloseTo(UP.x * reach);
    expect(head.y).toBeCloseTo(UP.y * reach);
    expect(head.z).toBeCloseTo(UP.z * reach);
  });

  it('disposes without throwing in either state', () => {
    const actor = createActor(reeve);
    actor.dispose();
    const other = createActor(reeve);
    other.setArt(new Texture());
    other.dispose();
  });
});
