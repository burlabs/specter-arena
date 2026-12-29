import { describe, expect, it } from 'vitest';
import { assignSlots, pairKey } from './assignment.ts';
import { botIds, circle, corridor, frameOf, rock, taskSpecs, testNav } from './navTestKit.ts';
import { distance } from './geometry.ts';
import { PILOT_NAV } from './pilotNav.ts';
import { buildSlots, poolSlots } from './slots.ts';

const seatsOf = (assignment: ReturnType<typeof assignSlots>) => [...assignment.seats.values()].map((seat) => [seat.id, seat.slotId] as const).sort();

describe('assignSlots', () => {
  it('seats every Bot and task of a frame with 3, 5 and 11 Bots, with no cap', () => {
    for (const count of [3, 5, 11]) {
      const bots = botIds(count);
      const tasks = taskSpecs(count, (index) => [bots[index]!]);
      const assignment = assignSlots(PILOT_NAV, frameOf(bots, tasks));
      expect(assignment.seats.size).toBe(count * 2);
      expect(assignment.listOnly).toEqual([]);
      expect(assignment.reservations.map((pair) => pair.status)).toEqual(Array(count).fill('staged'));
    }
  });

  it('puts Bots on the allied side, tasks on the foe side, and every pair apart along route distance', () => {
    const bots = botIds(5);
    const assignment = assignSlots(PILOT_NAV, frameOf(bots, taskSpecs(5, (index) => [bots[index]!])));
    for (const seat of assignment.seats.values()) expect(seat.pool).toBe(seat.kind === 'specter' ? 'ally' : 'foe');
    for (const pair of assignment.reservations) {
      expect(pair.routeDistance).toBeGreaterThan(14);
      expect(distance(assignment.seats.get(pair.bindingId)!.point, assignment.seats.get(pair.taskId)!.point)).toBeGreaterThan(10);
    }
  });

  it('never gives two actors the same slot or overlapping click targets', () => {
    const bots = botIds(11);
    const assignment = assignSlots(PILOT_NAV, frameOf(bots, taskSpecs(15, (index) => [bots[index % 11]!])));
    const seats = [...assignment.seats.values()];
    expect(new Set(seats.map((seat) => seat.slotId)).size).toBe(seats.length);
    const minimum = 2 * Math.max(PILOT_NAV.clickShapes.specter, PILOT_NAV.clickShapes.task);
    for (const [index, a] of seats.entries()) for (const b of seats.slice(index + 1)) expect(distance(a.point, b.point)).toBeGreaterThanOrEqual(minimum - 1e-6);
  });

  it('is the same when the input is reordered', () => {
    const bots = botIds(8);
    const tasks = taskSpecs(10, (index) => [bots[index % 8]!]);
    const frame = frameOf(bots, tasks);
    const shuffled = frameOf([...bots].reverse(), [...tasks].reverse());
    expect(seatsOf(assignSlots(PILOT_NAV, shuffled))).toEqual(seatsOf(assignSlots(PILOT_NAV, frame)));
    expect(assignSlots(PILOT_NAV, shuffled).reservations).toEqual(assignSlots(PILOT_NAV, frame).reservations);
  });

  it('does not reshuffle on a normal poll, and a newcomer or a departure moves nobody else', () => {
    const bots = botIds(6);
    const tasks = taskSpecs(6, (index) => [bots[index]!]);
    const first = assignSlots(PILOT_NAV, frameOf(bots, tasks));
    const again = assignSlots(PILOT_NAV, frameOf(bots, tasks), first);
    expect(seatsOf(again)).toEqual(seatsOf(first));

    const joined = assignSlots(PILOT_NAV, frameOf(['bnd_000', ...bots], tasks), first);
    for (const [id, slotId] of seatsOf(first)) expect(joined.seats.get(id)!.slotId).toBe(slotId);
    expect(joined.seats.get('bnd_000')!.slotId).not.toBe(first.seats.get(bots[0]!)!.slotId);

    const left = assignSlots(PILOT_NAV, frameOf(bots.slice(1), tasks.slice(1)), first);
    for (const [id, slotId] of seatsOf(left)) expect(first.seats.get(id)!.slotId).toBe(slotId);
  });

  it('frees the slot of a removed task and gives it to the next newcomer', () => {
    const bots = botIds(2);
    const first = assignSlots(PILOT_NAV, frameOf(bots, taskSpecs(3, () => [bots[0]!])));
    const freed = first.seats.get('tsk_002')!.slotId;
    const second = assignSlots(PILOT_NAV, frameOf(bots, [taskSpecs(3)[0]!, taskSpecs(3)[2]!, { taskId: 'tsk_009' }]), first);
    expect(second.seats.has('tsk_002')).toBe(false);
    expect(second.seats.get('tsk_009')!.slotId).toBe(freed);
    expect(second.reservations.some((pair) => pair.taskId === 'tsk_002')).toBe(false);
  });

  it('keeps several tasks of one Bot as separate reservations on separate slots', () => {
    const [bot] = botIds(1);
    const tasks = taskSpecs(3, () => [bot!]);
    const assignment = assignSlots(PILOT_NAV, frameOf([bot!], tasks));
    expect(assignment.reservations.map((pair) => pair.key)).toEqual(tasks.map((task) => pairKey(bot!, task.taskId)));
    expect(new Set(tasks.map((task) => assignment.seats.get(task.taskId)!.slotId)).size).toBe(3);
  });

  it('seats two Bots on the same task, and two Bots wearing one hero, as separate actors', () => {
    const bots = botIds(2);
    const frame = frameOf(bots, [{ taskId: 'tsk_001', engagedBy: bots }]);
    expect(new Set(frame.specters.map((specter) => specter.heroId)).size).toBe(1);
    const assignment = assignSlots(PILOT_NAV, frame);
    expect(assignment.seats.get(bots[0]!)!.slotId).not.toBe(assignment.seats.get(bots[1]!)!.slotId);
    expect(assignment.reservations.map((pair) => pair.bindingId)).toEqual(bots);
  });

  it('seats engaged newcomers before idle ones', () => {
    const bots = botIds(3);
    const assignment = assignSlots(PILOT_NAV, frameOf(bots, [{ taskId: 'tsk_001', engagedBy: [bots[2]!] }]));
    const [first] = poolSlots(PILOT_NAV, 'ally');
    expect(assignment.seats.get(bots[2]!)!.slotId).toBe(first!.id);
  });

  it('leaves out an actor with no placement but keeps the task in the frame untouched', () => {
    const bots = botIds(2);
    const frame = frameOf(bots, [{ taskId: 'tsk_001', engagedBy: [bots[0]!] }, { taskId: 'tsk_002', placed: false }]);
    const assignment = assignSlots(PILOT_NAV, frame);
    expect(assignment.seats.has('tsk_002')).toBe(false);
    expect(frame.tasks.map((task) => task.taskId)).toEqual(['tsk_001', 'tsk_002']);
  });

  it('puts overflow in the list instead of a slot, never drops it from the frame, and never seats it in an obstacle', () => {
    const capacity = poolSlots(PILOT_NAV, 'foe').length;
    const bots = botIds(1);
    const frame = frameOf(bots, taskSpecs(capacity + 3, () => [bots[0]!]));
    const assignment = assignSlots(PILOT_NAV, frame);
    expect(assignment.listOnly).toEqual(['tsk_' + String(capacity + 1).padStart(3, '0'), 'tsk_' + String(capacity + 2).padStart(3, '0'), 'tsk_' + String(capacity + 3).padStart(3, '0')]);
    expect(frame.tasks).toHaveLength(capacity + 3);
    expect(assignment.reservations.filter((pair) => pair.status === 'list-only')).toHaveLength(3);
    for (const seat of assignment.seats.values()) expect(PILOT_NAV.blockers.every((blocker) => blocker.shape.kind !== 'circle' || distance(seat.point, blocker.shape) >= blocker.shape.r + PILOT_NAV.clearance)).toBe(true);
  });

  it('overflows Bots from the lane into the clearing before listing them', () => {
    const lane = poolSlots(PILOT_NAV, 'ally').length;
    const assignment = assignSlots(PILOT_NAV, frameOf(botIds(lane + 2), []));
    expect([...assignment.seats.values()].filter((seat) => seat.pool === 'grove')).toHaveLength(2);
    expect(assignment.listOnly).toEqual([]);
  });

  it('reports no route when slots exist but no walkable path joins a seated pair, and leaves both seated', () => {
    const entries = { ally: { x: 0, z: 0 }, foe: { x: 60, z: 0 }, grove: { x: 30, z: 0 } };
    const config = testNav([corridor([[0, 0], [60, 0]], 3)], [], { entries });
    const bots = botIds(1);
    const frame = frameOf(bots, [{ taskId: 'tsk_001', engagedBy: bots }]);
    expect(buildSlots(config).length).toBeGreaterThan(10);
    config.blockers = [rock('a', 30, 0, 2.5), rock('b', 30, 2, 2.5), rock('c', 30, -2, 2.5)];
    const cut = assignSlots(config, frame);
    expect(cut.reservations[0]).toMatchObject({ status: 'no-route', routeDistance: null });
    expect(cut.seats.size).toBe(2);
  });

  it('flags a pair that is too close along its route when a Bot overflowed into a clearing beside the foe slots', () => {
    const entries = { ally: { x: 0, z: 0 }, foe: { x: 30, z: 0 }, grove: { x: 24, z: 6 } };
    const config = testNav([corridor([[0, 0], [30, 0]], 3), { id: 'clearing', shape: circle(24, 6, 5) }], [], { entries });
    const crowd = botIds(60);
    const first = assignSlots(config, frameOf(crowd, []));
    const overflowed = crowd.find((id) => first.seats.get(id)?.pool === 'grove')!;
    expect(overflowed).toBeDefined();
    const second = assignSlots(config, frameOf(crowd, [{ taskId: 'tsk_001', engagedBy: [overflowed] }]), first);
    expect(second.reservations[0]!.status).toBe('too-close');
  });

  it('forgets earlier seats when the revision changes', () => {
    const bots = botIds(2);
    const first = assignSlots(PILOT_NAV, frameOf(bots, []));
    const bumped = { ...PILOT_NAV, revision: { routes: 2, obstacles: 1 } };
    const second = assignSlots(bumped, frameOf([...bots, 'bnd_000'], []), first);
    expect(second.revision).toEqual({ routes: 2, obstacles: 1 });
    expect(second.seats.get('bnd_000')!.slotId).toBe(poolSlots(PILOT_NAV, 'ally')[0]!.id);
  });

  it('reads a frozen frame without changing it, and carries no work or XP value', () => {
    const bots = botIds(3);
    const frame = frameOf(bots, taskSpecs(3, (index) => [bots[index]!]));
    const before = JSON.stringify(frame);
    const deepFreeze = (value: unknown): void => {
      if (typeof value !== 'object' || value === null || Object.isFrozen(value)) return;
      Object.freeze(value);
      for (const inner of Object.values(value)) deepFreeze(inner);
    };
    deepFreeze(frame);
    const assignment = assignSlots(PILOT_NAV, frame);
    expect(JSON.stringify(frame)).toBe(before);
    expect(JSON.stringify(assignment, (_key, value) => (value instanceof Map ? [...value.entries()] : value))).not.toMatch(/xp|credit|reward/i);
  });
});
