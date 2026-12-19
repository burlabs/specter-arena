import { BoxGeometry, ConeGeometry, LineSegments, Mesh, PlaneGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { buildBlockoutScene, MARKER_COLORS } from './blockoutScene.ts';
import { disposeTree } from '../spikeRenderer.ts';
import { MARKERS, PILOT, surfaceHeight, WORLD_DEPTH, WORLD_WIDTH } from './worldConfig.ts';

describe('buildBlockoutScene', () => {
  const { scene, markers } = buildBlockoutScene();
  const meshes: Mesh[] = [];
  scene.traverse((node) => {
    if (node instanceof Mesh) meshes.push(node);
  });

  it('has a ground that covers the world rectangle and sinks into the river', () => {
    const ground = meshes.find((mesh) => mesh.geometry instanceof PlaneGeometry)!;
    ground.geometry.computeBoundingBox();
    const box = ground.geometry.boundingBox!;
    expect(box.max.x - box.min.x).toBeCloseTo(WORLD_WIDTH, 4);
    expect(box.max.z - box.min.z).toBeCloseTo(WORLD_DEPTH, 4);
    expect(box.min.y).toBeLessThan(-0.5);
    expect(box.max.y).toBe(0);
  });

  it('puts a raised deck on the central crossing, above the river and the lane', () => {
    const boxes = meshes.filter((mesh) => mesh.geometry instanceof BoxGeometry);
    expect(boxes).toHaveLength(3);
    const deck = boxes[0]!;
    expect(deck.position.x).toBe(PILOT.bridgeCenter.x);
    expect(deck.position.z).toBe(PILOT.bridgeCenter.z);
    expect(deck.position.y).toBeGreaterThan(surfaceHeight(PILOT.bridgeCenter.x, PILOT.bridgeCenter.z) + 1);
  });

  it('draws clear edges on the bridge parts and the clearing', () => {
    let lines = 0;
    scene.traverse((node) => {
      if (node instanceof LineSegments) lines += 1;
    });
    expect(lines).toBe(4);
  });

  it('places one cone per fixture marker, on the surface, in its own colour', () => {
    expect([...markers.keys()]).toEqual(MARKERS.map((marker) => marker.id));
    for (const marker of MARKERS) {
      const mesh = markers.get(marker.id)!;
      expect(mesh.geometry).toBeInstanceOf(ConeGeometry);
      expect(mesh.position.x).toBe(marker.x);
      expect(mesh.position.z).toBe(marker.z);
      expect(mesh.position.y).toBeCloseTo(surfaceHeight(marker.x, marker.z) + 1.2, 9);
      expect((mesh.material as unknown as { color: { getHex: () => number } }).color.getHex()).toBe(MARKER_COLORS[marker.kind]);
    }
  });

  it('disposes every geometry and material it created', () => {
    const fresh = buildBlockoutScene();
    const disposed: string[] = [];
    fresh.scene.traverse((node) => {
      const mesh = node as Mesh;
      if (mesh.geometry === undefined) return;
      mesh.geometry.addEventListener('dispose', () => disposed.push('geometry'));
      (mesh.material as { addEventListener: (type: string, listener: () => void) => void }).addEventListener('dispose', () => disposed.push('material'));
    });
    disposeTree(fresh.scene);
    const count = [...fresh.markers.keys()].length + 4 + 3 + 4;
    expect(disposed.filter((kind) => kind === 'geometry')).toHaveLength(count);
    expect(disposed.filter((kind) => kind === 'material')).toHaveLength(count);
  });
});
