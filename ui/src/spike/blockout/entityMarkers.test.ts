import { BoxGeometry, CylinderGeometry, Group, MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { sampleFrame } from '../../../test-support/arena-frame.ts';
import { createEntityMarkers, ENTITY_COLORS } from './entityMarkers.ts';
import { PILOT_NAV } from './nav/pilotNav.ts';
import { poolSlots } from './nav/slots.ts';
import { surfaceHeight } from './worldConfig.ts';

const colorOf = (mesh: { material: unknown }) => (mesh.material as MeshStandardMaterial).color.getHex();

describe('createEntityMarkers', () => {
  it('draws one marker per seated Bot and task, keyed by bindingId and task id, on a validated slot', () => {
    const world = new Group();
    const markers = createEntityMarkers(world);
    const frame = sampleFrame();
    markers.sync(frame);
    expect([...markers.meshes.keys()].sort()).toEqual([...frame.specters.map((specter) => specter.bindingId), ...frame.tasks.map((task) => task.taskId)].sort());
    const bot = frame.specters[0]!;
    const mesh = markers.meshes.get(bot.bindingId)!;
    const [first] = poolSlots(PILOT_NAV, 'ally');
    const seat = markers.navigator.assignment()!.seats.get(bot.bindingId)!;
    expect(poolSlots(PILOT_NAV, 'ally').map((slot) => slot.id)).toContain(seat.slotId);
    expect(first).toBeDefined();
    expect([mesh.position.x, mesh.position.z]).toEqual([seat.point.x, seat.point.z]);
    expect(mesh.position.y).toBeCloseTo(surfaceHeight(seat.point.x, seat.point.z) + 1.1);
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

  it('walks a newcomer to its slot as time passes and reports when everything has arrived', () => {
    const markers = createEntityMarkers(new Group());
    const frame = sampleFrame();
    expect(markers.sync({ ...frame, animate: true }, 0)).toBe(false);
    const joined = { ...frame, animate: true, specters: [...frame.specters, { ...frame.specters[0]!, bindingId: 'spike-test-c' }] };
    expect(markers.sync(joined, 1000)).toBe(true);
    const mesh = markers.meshes.get('spike-test-c')!;
    const start = [mesh.position.x, mesh.position.z];
    expect(markers.tick(1500)).toBe(true);
    expect([mesh.position.x, mesh.position.z]).not.toEqual(start);
    expect(markers.tick(60_000)).toBe(false);
    const seat = markers.navigator.assignment()!.seats.get('spike-test-c')!;
    expect(mesh.position.x).toBeCloseTo(seat.point.x);
  });

  it('draws no marker for an entity the pools could not seat, and does not touch the frame', () => {
    const markers = createEntityMarkers(new Group());
    const frame = sampleFrame();
    const crowd = Array.from({ length: 60 }, (_, index) => ({ ...frame.specters[0]!, bindingId: `crowd-${String(index).padStart(2, '0')}` }));
    markers.sync({ ...frame, specters: crowd });
    const listed = markers.navigator.assignment()!.listOnly;
    expect(listed.length).toBeGreaterThan(0);
    for (const id of listed) expect(markers.meshes.has(id)).toBe(false);
    expect(markers.meshes.size).toBe(markers.navigator.assignment()!.seats.size);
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
