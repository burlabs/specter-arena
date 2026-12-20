import { BoxGeometry, CylinderGeometry, Group, MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { sampleFrame } from '../../../test-support/arena-frame.ts';
import { createEntityMarkers, ENTITY_COLORS } from './entityMarkers.ts';
import { normalizedToWorld, surfaceHeight } from './worldConfig.ts';

const colorOf = (mesh: { material: unknown }) => (mesh.material as MeshStandardMaterial).color.getHex();

describe('createEntityMarkers', () => {
  it('draws one marker per placed Bot and task, keyed by bindingId and task id, at the frame’s world position', () => {
    const world = new Group();
    const markers = createEntityMarkers(world);
    const frame = sampleFrame();
    markers.sync(frame);
    expect([...markers.meshes.keys()].sort()).toEqual([...frame.specters.map((specter) => specter.bindingId), ...frame.tasks.map((task) => task.taskId)].sort());
    const bot = frame.specters[0]!;
    const mesh = markers.meshes.get(bot.bindingId)!;
    const at = normalizedToWorld(bot.placement!);
    expect([mesh.position.x, mesh.position.z]).toEqual([at.x, at.z]);
    expect(mesh.position.y).toBeCloseTo(surfaceHeight(at.x, at.z) + 1.1);
    expect(mesh.geometry).toBeInstanceOf(CylinderGeometry);
    expect(markers.meshes.get(frame.tasks[0]!.taskId)!.geometry).toBeInstanceOf(BoxGeometry);
    expect(world.getObjectByName('frame-entities')!.children).toHaveLength(markers.meshes.size);
  });

  it('keeps two Bots wearing one hero as two markers', () => {
    const markers = createEntityMarkers(new Group());
    markers.sync(sampleFrame());
    const [a, b] = ['spike-test-a', 'spike-test-b'].map((id) => markers.meshes.get(id)!);
    expect(a).not.toBe(b);
    expect([a!.position.x, a!.position.z]).not.toEqual([b!.position.x, b!.position.z]);
  });

  it('highlights the selected entity and nothing else', () => {
    const markers = createEntityMarkers(new Group());
    const frame = sampleFrame();
    markers.sync({ ...frame, selection: { kind: 'specter', bindingId: 'spike-test-b' } });
    expect(colorOf(markers.meshes.get('spike-test-b')!)).toBe(ENTITY_COLORS.selected);
    expect(colorOf(markers.meshes.get('spike-test-a')!)).toBe(ENTITY_COLORS.specter);
    expect(colorOf(markers.meshes.get(frame.tasks[0]!.taskId)!)).toBe(ENTITY_COLORS.task);
    markers.sync({ ...frame, selection: null });
    expect(colorOf(markers.meshes.get('spike-test-b')!)).toBe(ENTITY_COLORS.specter);
  });

  it('reuses a marker across frames, removes the ones that left and ignores entities with no placement', () => {
    const markers = createEntityMarkers(new Group());
    const frame = sampleFrame();
    markers.sync(frame);
    const kept = markers.meshes.get('spike-test-b');
    markers.sync({ ...frame, specters: [{ ...frame.specters[0]!, placement: null }, frame.specters[1]!], tasks: [] });
    expect([...markers.meshes.keys()]).toEqual(['spike-test-b']);
    expect(markers.meshes.get('spike-test-b')).toBe(kept);
    markers.sync(null);
    expect(markers.meshes.size).toBe(0);
  });
});
