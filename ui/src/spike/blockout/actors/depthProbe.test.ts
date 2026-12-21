import { Group } from 'three';
import { describe, expect, it } from 'vitest';
import { BACK } from '../blockoutCamera.ts';
import type { ActorAnchor } from './actorLayer.ts';
import { createDepthProbe } from './depthProbe.ts';

const anchor = (id: string, kind: 'specter' | 'task', x: number): ActorAnchor => ({ id, kind, label: null, ground: { x, y: 1, z: 2 }, head: { x, y: 3, z: 2 }, selected: false, placeholder: false, cue: false });

describe('createDepthProbe', () => {
  it('is hidden until there is a Bot, then stands toward the camera from the first Bot by id', () => {
    const world = new Group();
    const probe = createDepthProbe(world);
    expect(world.getObjectByName('depth-probe')).toBe(probe.pillar);
    expect(probe.pillar.visible).toBe(false);
    probe.follow([anchor('z-task', 'task', 0)]);
    expect(probe.pillar.visible).toBe(false);
    probe.follow([anchor('b', 'specter', 10), anchor('a', 'specter', 4)]);
    expect(probe.pillar.visible).toBe(true);
    const toward = Math.hypot(BACK.x, BACK.z);
    expect(probe.pillar.position.x).toBeCloseTo(4 + (BACK.x / toward) * 1.2);
    expect(probe.pillar.position.z).toBeCloseTo(2 + (BACK.z / toward) * 1.2);
    expect(probe.pillar.position.y).toBeGreaterThan(1);
  });
});
