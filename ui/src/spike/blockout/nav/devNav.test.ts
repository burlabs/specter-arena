import { describe, expect, it } from 'vitest';
import { assignSlots } from './assignment.ts';
import { sampleFrame } from '../../../../test-support/arena-frame.ts';
import { artFailureForSearch, botLimitForSearch, depthProbeForSearch, lightGroundForSearch, heroOverrideForSearch, limitBots, navForSearch, treeForSearch, walledNav, withHeroes } from './devNav.ts';
import { isWalkable } from './geometry.ts';
import { botIds, frameOf, taskSpecs } from './navTestKit.ts';
import { findPath } from './pathfinder.ts';
import { PILOT_NAV } from './pilotNav.ts';

describe('devNav', () => {
  it('walls the lane so the foe side cannot be reached, and bumps the obstacle revision', () => {
    const walled = walledNav();
    expect(walled.revision).toEqual({ routes: 1, obstacles: 3 });
    expect(findPath(walled, walled.entries.ally, walled.entries.foe)).toBeNull();
    expect(findPath(PILOT_NAV, PILOT_NAV.entries.ally, PILOT_NAV.entries.foe)).not.toBeNull();
  });

  it('leaves Bots and tasks at valid staging slots on their own side, with no route between them', () => {
    const bots = botIds(3);
    const walled = walledNav();
    const assignment = assignSlots(walled, frameOf(bots, taskSpecs(2, (index) => [bots[index]!])));
    expect(assignment.seats.size).toBe(5);
    expect(assignment.listOnly).toEqual([]);
    expect(assignment.reservations.map((pair) => pair.status)).toEqual(['no-route', 'no-route']);
    for (const seat of assignment.seats.values()) expect(isWalkable(walled, seat.point, 'ground')).toBe(true);
  });

  it('is chosen by the navwall query flag only', () => {
    expect(navForSearch('?spike=1&navwall=1').revision.obstacles).toBe(3);
    expect(navForSearch('?spike=1')).toBe(PILOT_NAV);
    expect(navForSearch('?navwall=0')).toBe(PILOT_NAV);
  });

  it('limits the drawn field to the first N Bots and the tasks they are engaged in, without touching the frame', () => {
    const bots = botIds(6);
    const frame = frameOf(bots, taskSpecs(6, (index) => [bots[index]!]));
    const before = JSON.stringify(frame);
    const limited = limitBots(frame, 3)!;
    expect(limited.specters.map((specter) => specter.bindingId)).toEqual(bots.slice(0, 3));
    expect(limited.tasks.map((task) => task.taskId)).toEqual(['tsk_001', 'tsk_002', 'tsk_003']);
    expect(JSON.stringify(frame)).toBe(before);
    expect(limitBots(frame, null)).toBe(frame);
    expect(limitBots(null, 3)).toBeNull();
    expect(botLimitForSearch('?navbots=5')).toBe(5);
    expect(botLimitForSearch('?navbots=0')).toBeNull();
    expect(botLimitForSearch('?spike=1')).toBeNull();
  });
});

describe('hero override', () => {
  it('reads a list, all eleven, or nothing', () => {
    expect(heroOverrideForSearch('?actorheroes=reeve,reeve')).toEqual(['reeve', 'reeve']);
    expect(heroOverrideForSearch('?actorheroes=all')).toHaveLength(11);
    expect(heroOverrideForSearch('?actorheroes=nobody')).toBeNull();
    expect(heroOverrideForSearch('?spike=1')).toBeNull();
  });

  it('dresses a copy of the frame by Bot order, repeating the list, and leaves the original alone', () => {
    const frame = sampleFrame();
    const dressed = withHeroes(frame, ['reeve', 'bur'])!;
    expect(dressed.specters.map((specter) => specter.heroId)).toEqual(['reeve', 'bur']);
    expect(frame.specters.map((specter) => specter.heroId)).toEqual(['vell', 'vell']);
    expect(withHeroes(frame, ['moss'])!.specters.map((specter) => specter.heroId)).toEqual(['moss', 'moss']);
    expect(withHeroes(frame, null)).toBe(frame);
    expect(withHeroes(null, ['moss'])).toBeNull();
  });
});

describe('depth probe flag', () => {
  it('is on only for depthprobe=1', () => {
    expect(depthProbeForSearch('?depthprobe=1')).toBe(true);
    expect(depthProbeForSearch('?depthprobe=0')).toBe(false);
    expect(depthProbeForSearch('')).toBe(false);
  });
});

describe('screenshot flags', () => {
  it('turn on only for their own values', () => {
    expect(lightGroundForSearch('?actorground=light')).toBe(true);
    expect(lightGroundForSearch('?actorground=dark')).toBe(false);
    expect(artFailureForSearch('?actorart=none')).toBe(true);
    expect(artFailureForSearch('')).toBe(false);
  });
});

describe('tree flag', () => {
  it('leaves the tree out only for tree=0', () => {
    expect(treeForSearch('?tree=0')).toBe(false);
    expect(treeForSearch('?tree=1')).toBe(true);
    expect(treeForSearch('')).toBe(true);
  });
});
