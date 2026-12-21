import { Group, Mesh, MeshBasicMaterial, Texture, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { sampleFrame } from '../../../../test-support/arena-frame.ts';
import type { ArenaSceneFrame } from '../../../arena/frame/sceneFrame.ts';
import { createNavigator } from '../nav/navigator.ts';
import { PILOT_NAV } from '../nav/pilotNav.ts';
import { poolSlots } from '../nav/slots.ts';
import { surfaceHeight } from '../worldConfig.ts';
import { createActorLayer } from './actorLayer.ts';
import type { ArtStore } from './actorLayer.ts';

type Settled = Record<string, { status: 'ready'; texture: Texture } | { status: 'failed' } | { status: 'loading' }>;
const storeOf = (settled: Settled = {}): ArtStore => ({ state: (key: string) => settled[key] ?? { status: 'failed' }, dispose: vi.fn() }) as unknown as ArtStore;
const layerOf = (settled: Settled = {}) => createActorLayer(new Group(), createNavigator(PILOT_NAV), storeOf(settled), PILOT_NAV.clickShapes);
const withHero = (frame: ArenaSceneFrame, hero: 'reeve' | 'vell'): ArenaSceneFrame => ({ ...frame, specters: frame.specters.map((specter) => ({ ...specter, heroId: hero })) });

describe('createActorLayer', () => {
  it('draws one actor per seated Bot and task, keyed by bindingId and task id, on a validated slot', () => {
    const world = new Group();
    const layer = createActorLayer(world, createNavigator(PILOT_NAV), storeOf(), PILOT_NAV.clickShapes);
    const frame = sampleFrame();
    layer.sync(frame);
    expect([...layer.actors.keys()].sort()).toEqual([...frame.specters.map((specter) => specter.bindingId), ...frame.tasks.map((task) => task.taskId)].sort());
    const bot = frame.specters[0]!;
    const seat = layer.navigator.assignment()!.seats.get(bot.bindingId)!;
    expect(poolSlots(PILOT_NAV, 'ally').map((slot) => slot.id)).toContain(seat.slotId);
    const root = layer.actors.get(bot.bindingId)!.root;
    expect([root.position.x, root.position.z]).toEqual([seat.point.x, seat.point.z]);
    expect(root.position.y).toBeCloseTo(surfaceHeight(seat.point.x, seat.point.z));
    expect(world.getObjectByName('frame-entities')!.children).toHaveLength(layer.actors.size);
  });

  it('keeps two Bots wearing one hero as two actors', () => {
    const layer = layerOf();
    layer.sync(withHero(sampleFrame(), 'reeve'));
    const [a, b] = ['spike-test-a', 'spike-test-b'].map((id) => layer.actors.get(id)!);
    expect(a).not.toBe(b);
    expect([a!.root.position.x, a!.root.position.z]).not.toEqual([b!.root.position.x, b!.root.position.z]);
  });

  it('wears each hero\'s own art when ready, and swaps once when the Bot is given another hero', () => {
    const reeveArt = new Texture();
    const vellArt = new Texture();
    const layer = layerOf({ 'hero-reeve-sprite': { status: 'ready', texture: reeveArt }, 'hero-vell-sprite': { status: 'ready', texture: vellArt }, 'minion-patchling-sprite': { status: 'ready', texture: reeveArt } });
    layer.sync(withHero(sampleFrame(), 'reeve'));
    const spriteOf = () => layer.actors.get('spike-test-a')!.visual.getObjectByName('sprite') as Mesh;
    expect((spriteOf().material as MeshBasicMaterial).map).toBe(reeveArt);
    expect(layer.actors.get(sampleFrame().tasks[0]!.taskId)!.placeholder()).toBe(false);
    layer.sync(withHero(sampleFrame(), 'vell'));
    expect((spriteOf().material as MeshBasicMaterial).map).toBe(vellArt);
  });

  it('keeps a labelled placeholder for a Bot with no hero', () => {
    const layer = layerOf({ 'hero-reeve-sprite': { status: 'ready', texture: new Texture() } });
    const frame = sampleFrame();
    layer.sync({ ...frame, specters: frame.specters.map((specter) => ({ ...specter, heroId: null })) });
    expect(layer.actors.get('spike-test-a')!.placeholder()).toBe(true);
    expect(layer.anchors().find((anchor) => anchor.id === 'spike-test-a')!.label).toBe(frame.specters[0]!.displayName);
  });

  it('dims an unknown Bot and a defeated task from the frame, and has a pick proxy for each', () => {
    const layer = layerOf({ 'hero-vell-sprite': { status: 'ready', texture: new Texture() }, 'minion-patchling-sprite': { status: 'ready', texture: new Texture() } });
    const frame = sampleFrame();
    layer.sync({ ...frame, specters: [{ ...frame.specters[0]!, condition: 'unknown' }, frame.specters[1]!], tasks: frame.tasks.map((task, index) => ({ ...task, defeated: index === 0 })) });
    const opacity = (id: string) => ((layer.actors.get(id)!.visual.getObjectByName('sprite') as Mesh).material as MeshBasicMaterial).opacity;
    expect(opacity('spike-test-a')).toBe(0.85);
    expect(opacity('spike-test-b')).toBe(1);
    expect(opacity(frame.tasks[0]!.taskId)).toBe(0.8);
    for (const actor of layer.actors.values()) expect(actor.proxy.userData.entityId).toBe(actor.spec.id);
  });

  it('falls back to the placeholder when art failed and does not swap while loading', () => {
    const layer = layerOf({ 'hero-reeve-sprite': { status: 'loading' } });
    layer.sync(withHero(sampleFrame(), 'reeve'));
    expect(layer.actors.get('spike-test-a')!.placeholder()).toBe(true);
    expect(layer.anchors().find((anchor) => anchor.id === 'spike-test-a')!.placeholder).toBe(true);
  });

  it('does not re-create the sprite on later frames', () => {
    const texture = new Texture();
    const layer = layerOf({ 'hero-reeve-sprite': { status: 'ready', texture } });
    layer.sync(withHero(sampleFrame(), 'reeve'));
    const first = layer.actors.get('spike-test-a')!.visual.getObjectByName('sprite');
    layer.sync(withHero(sampleFrame(), 'reeve'));
    expect(layer.actors.get('spike-test-a')!.visual.getObjectByName('sprite')).toBe(first);
  });

  it('walks a newcomer root to its slot and reports when everything has arrived, moving only the root', () => {
    const layer = layerOf();
    const frame = sampleFrame();
    expect(layer.sync({ ...frame, animate: true }, 0)).toBe(false);
    const joined = { ...frame, animate: true, specters: [...frame.specters, { ...frame.specters[0]!, bindingId: 'spike-test-c' }] };
    expect(layer.sync(joined, 1000)).toBe(true);
    const actor = layer.actors.get('spike-test-c')!;
    const start = actor.root.position.clone();
    expect(layer.tick(1500)).toBe(true);
    expect(actor.root.position.distanceTo(start)).toBeGreaterThan(0);
    expect(actor.visual.position.x).toBe(0);
    expect(actor.visual.position.z).toBe(0);
    expect(layer.tick(60_000)).toBe(false);
    const seat = layer.navigator.assignment()!.seats.get('spike-test-c')!;
    expect(actor.root.position.x).toBeCloseTo(seat.point.x);
  });

  it('bobs the visual layer while the frame animates and never moves the root for it', () => {
    const layer = layerOf();
    const frame = { ...sampleFrame(), animate: true };
    layer.sync(frame, 0);
    const actor = layer.actors.get('spike-test-a')!;
    const rest = actor.root.position.clone();
    const lifts = [0, 450, 900, 1350].map((time) => (layer.tick(time), actor.visual.position.y));
    expect(Math.max(...lifts)).toBeGreaterThan(0);
    expect(actor.root.position.distanceTo(rest)).toBe(0);
    expect(layer.animating()).toBe(true);
    layer.sync({ ...frame, animate: false }, 0);
    expect(layer.animating()).toBe(false);
    expect(actor.visual.position.y).toBe(0);
  });

  it('turns a minion toward its Bot on screen without moving it, and leaves Specters unmirrored', () => {
    const layer = layerOf();
    const frame = sampleFrame();
    layer.sync(frame);
    const task = frame.tasks[0]!;
    const minion = layer.actors.get(task.taskId)!;
    const opponent = layer.actors.get(task.engagedBy[0]!)!;
    const rootBefore = minion.root.position.clone();
    const facesLeft = (opponent.root.position.x - minion.root.position.x) * 0.7071 + (opponent.root.position.z - minion.root.position.z) * -0.7071 < 0;
    expect(minion.visual.scale.x < 0).toBe(facesLeft);
    layer.sync({ ...frame, tasks: frame.tasks.map((entry) => ({ ...entry, engagedBy: [] })) });
    expect(minion.visual.scale.x).toBeLessThan(0);
    expect(minion.root.position.distanceTo(rootBefore)).toBe(0);
    for (const specter of frame.specters) expect(layer.actors.get(specter.bindingId)!.visual.scale.x).toBeGreaterThan(0);
  });

  it('marks only the selected actor', () => {
    const layer = layerOf();
    const frame = sampleFrame();
    layer.sync({ ...frame, selection: { kind: 'specter', bindingId: 'spike-test-b' } });
    const selected = [...layer.actors.values()].filter((actor) => actor.ring.visible).map((actor) => actor.spec.id);
    expect(selected).toEqual(['spike-test-b']);
    layer.sync({ ...frame, selection: { kind: 'work', workId: frame.tasks[0]!.taskId } });
    expect([...layer.actors.values()].filter((actor) => actor.ring.visible).map((actor) => actor.spec.id)).toEqual([frame.tasks[0]!.taskId]);
    layer.sync({ ...frame, selection: null });
    expect([...layer.actors.values()].some((actor) => actor.ring.visible)).toBe(false);
  });

  it('reports label, head and ground anchors that follow the root, and the XP cue only for its recipient', () => {
    const layer = layerOf();
    const frame = sampleFrame();
    const cued = { ...frame, cues: [{ id: 'cue-1', taskId: frame.tasks[0]!.taskId, bindingId: 'spike-test-a', durationMs: 1000 }] };
    layer.sync(cued);
    const anchors = layer.anchors();
    const a = anchors.find((anchor) => anchor.id === 'spike-test-a')!;
    expect(a.label).toBe(frame.specters[0]!.displayName);
    expect(a.cue).toBe(true);
    expect(anchors.find((anchor) => anchor.id === 'spike-test-b')!.cue).toBe(false);
    const root = layer.actors.get('spike-test-a')!.root;
    expect(a.ground).toEqual({ x: root.position.x, y: root.position.y, z: root.position.z });
    expect(a.head.y).toBeGreaterThan(a.ground.y);
    expect(anchors.find((anchor) => anchor.kind === 'task')!.label).toBe('task');
    const art = layerOf({ 'minion-patchling-sprite': { status: 'ready', texture: new Texture() } });
    art.sync(frame);
    expect(art.anchors().find((anchor) => anchor.kind === 'task')!.label).toBeNull();
  });

  it('draws no actor for an entity the pools could not seat, removes the ones that left, and clears with no frame', () => {
    const layer = layerOf();
    const frame = sampleFrame();
    const crowd = Array.from({ length: 60 }, (_, index) => ({ ...frame.specters[0]!, bindingId: `crowd-${String(index).padStart(2, '0')}` }));
    layer.sync({ ...frame, specters: crowd });
    for (const id of layer.navigator.assignment()!.listOnly) expect(layer.actors.has(id)).toBe(false);
    expect(layer.actors.size).toBe(layer.navigator.assignment()!.seats.size);
    const kept = layerOf();
    kept.sync(frame);
    const b = kept.actors.get('spike-test-b');
    kept.sync({ ...frame, specters: [{ ...frame.specters[0]!, placement: null }, frame.specters[1]!], tasks: [] });
    expect([...kept.actors.keys()]).toEqual(['spike-test-b']);
    expect(kept.actors.get('spike-test-b')).toBe(b);
    kept.sync(null);
    expect(kept.actors.size).toBe(0);
  });

  it('does not touch the frame and disposes its store', () => {
    const store = storeOf();
    const layer = createActorLayer(new Group(), createNavigator(PILOT_NAV), store, PILOT_NAV.clickShapes);
    const frame = sampleFrame();
    const before = JSON.stringify(frame);
    layer.sync(frame);
    expect(JSON.stringify(frame)).toBe(before);
    layer.dispose();
    expect(store.dispose).toHaveBeenCalled();
    expect(layer.actors.size).toBe(0);
  });

  it('uses unlit materials for every drawn sprite', () => {
    const layer = layerOf({ 'hero-reeve-sprite': { status: 'ready', texture: new Texture() } });
    layer.sync(withHero(sampleFrame(), 'reeve'));
    const sprite = layer.actors.get('spike-test-a')!.visual.getObjectByName('sprite') as Mesh;
    expect(sprite.material).toBeInstanceOf(MeshBasicMaterial);
    expect(new Vector3().copy(sprite.position).z).toBeGreaterThan(0);
  });
});
