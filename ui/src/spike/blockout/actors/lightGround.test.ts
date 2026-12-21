import { Color, Group, Mesh, MeshStandardMaterial, Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { buildBlockoutScene } from '../blockoutScene.ts';
import { LIGHT_BACKGROUND, LIGHT_GROUND, lightenGround } from './lightGround.ts';

describe('lightenGround', () => {
  it('paints the background and the ground pale, and nothing else', () => {
    const { scene, world } = buildBlockoutScene();
    const ground = world.getObjectByName('ground') as Mesh;
    const lane = world.children.find((child) => child !== ground && child instanceof Mesh) as Mesh;
    const laneBefore = (lane.material as MeshStandardMaterial).color.getHex();
    lightenGround(scene, world);
    expect((scene.background as Color).getHex()).toBe(LIGHT_BACKGROUND);
    expect((ground.material as MeshStandardMaterial).color.getHex()).toBe(LIGHT_GROUND);
    expect((lane.material as MeshStandardMaterial).color.getHex()).toBe(laneBefore);
  });

  it('survives a world with no ground', () => {
    const scene = new Scene();
    lightenGround(scene, new Group());
    expect((scene.background as Color).getHex()).toBe(LIGHT_BACKGROUND);
  });
});
