import { describe, expect, it, vi } from 'vitest';
import { distance, isWalkable } from './geometry.ts';
import { botIds, frameOf, taskSpecs } from './navTestKit.ts';
import { createNavigator, WALK_SPEED } from './navigator.ts';
import { PILOT_NAV } from './pilotNav.ts';
import { PILOT } from '../worldConfig.ts';

const withAnimate = (frame: ReturnType<typeof frameOf>, animate: boolean) => ({ ...frame, animate });

describe('createNavigator', () => {
  it('seats the first frame at once: nothing marches in when the panel opens', () => {
    const navigator = createNavigator(PILOT_NAV);
    const bots = botIds(4);
    navigator.update(withAnimate(frameOf(bots, taskSpecs(3)), true), 0, true);
    expect(navigator.moving(0)).toBe(false);
    for (const pose of navigator.poses(0).values()) expect(pose.arrived).toBe(true);
  });

  it('walks a newcomer from its entry to its slot at a steady speed, and only that one', () => {
    const navigator = createNavigator(PILOT_NAV);
    const bots = botIds(3);
    navigator.update(frameOf(bots, []), 0, true);
    const settled = navigator.poses(0);
    navigator.update(frameOf([...bots, 'bnd_999'], []), 1000, true);
    expect(navigator.moving(1000)).toBe(true);
    const seat = navigator.assignment()!.seats.get('bnd_999')!;
    expect(navigator.poses(1000).get('bnd_999')).toMatchObject({ x: PILOT_NAV.entries.ally.x, z: PILOT_NAV.entries.ally.z, arrived: false });
    let last = navigator.poses(1000).get('bnd_999')!;
    let steps = 0;
    for (let t = 1100; navigator.moving(t); t += 100) {
      const pose = navigator.poses(t).get('bnd_999')!;
      expect(distance(pose, last)).toBeLessThanOrEqual(WALK_SPEED * 0.1 + 1e-6);
      expect(isWalkable(PILOT_NAV, pose, pose.layer)).toBe(true);
      last = pose;
      steps += 1;
      expect(steps).toBeLessThan(500);
    }
    const end = navigator.poses(60_000).get('bnd_999')!;
    expect(end.arrived).toBe(true);
    expect(distance(end, seat.point)).toBeLessThan(1e-6);
    for (const id of bots) expect(navigator.poses(1000).get(id)).toMatchObject({ x: settled.get(id)!.x, z: settled.get(id)!.z, arrived: true });
  });

  it('crosses the river on the deck at deck height when a Bot overflows into the clearing', () => {
    const navigator = createNavigator(PILOT_NAV);
    const crowd = botIds(24);
    navigator.update(frameOf(crowd.slice(0, 23), []), 0, true);
    navigator.update(frameOf(crowd, []), 0, true);
    const last = crowd[23]!;
    expect(navigator.assignment()!.seats.get(last)!.pool).toBe('grove');
    const heights = new Set<string>();
    for (let t = 0; navigator.moving(t); t += 100) {
      const pose = navigator.poses(t).get(last)!;
      heights.add(`${pose.layer}:${pose.layer === 'deck' ? pose.y : 'ground'}`);
    }
    expect(heights).toContain(`deck:${PILOT.bridgeHeight}`);
    expect(heights).toContain('ground:ground');
  });

  it('cancels the walk and the pose of an actor that left, and a stale walker never reappears', () => {
    const navigator = createNavigator(PILOT_NAV);
    navigator.update(frameOf(botIds(2), taskSpecs(1)), 0, true);
    navigator.update(frameOf(botIds(2), [...taskSpecs(1), { taskId: 'tsk_new' }]), 100, true);
    expect(navigator.moving(100)).toBe(true);
    navigator.update(frameOf(botIds(2), taskSpecs(1)), 200, true);
    expect(navigator.poses(200).has('tsk_new')).toBe(false);
    expect(navigator.moving(200)).toBe(false);
    navigator.update(frameOf(botIds(2), [...taskSpecs(1), { taskId: 'tsk_new' }]), 5000, true);
    expect(navigator.poses(5000).get('tsk_new')).toMatchObject({ x: PILOT_NAV.entries.foe.x, arrived: false });
  });

  it('moves a seated actor to its new slot when the revision changes the numbering, walking from its current spot', () => {
    const config = { ...PILOT_NAV };
    const navigator = createNavigator(config);
    navigator.update(frameOf(['bnd_002', 'bnd_003'], []), 0, true);
    const was = navigator.poses(0).get('bnd_002')!;
    config.revision = { routes: 2, obstacles: 1 };
    navigator.update(frameOf(['bnd_001', 'bnd_002', 'bnd_003'], []), 1000, true);
    const now = navigator.poses(1000).get('bnd_002')!;
    expect(distance(now, was)).toBeLessThan(1e-6);
    expect(navigator.moving(1000)).toBe(true);
    expect(navigator.poses(60_000).get('bnd_002')!.arrived).toBe(true);
  });

  it('seats at once when motion is off, and forgets everything on reset', () => {
    const navigator = createNavigator(PILOT_NAV);
    navigator.update(frameOf(botIds(2), []), 0, false);
    navigator.update(frameOf(botIds(3), []), 10, false);
    expect(navigator.moving(10)).toBe(false);
    navigator.reset();
    expect(navigator.assignment()).toBeUndefined();
    expect(navigator.poses(0).size).toBe(0);
  });

  it('never writes to the frame or to the network', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}'));
    const frame = frameOf(botIds(5), taskSpecs(5, (index) => [botIds(5)[index]!]));
    const before = JSON.stringify(frame);
    const navigator = createNavigator(PILOT_NAV);
    navigator.update(frame, 0, true);
    navigator.update(frame, 1000, true);
    navigator.poses(2000);
    expect(JSON.stringify(frame)).toBe(before);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
