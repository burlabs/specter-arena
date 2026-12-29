// SPECTER-SPIKE-ONLY: T08 slot assignment and per-pair reservations (FP-43). Pure: reads a frame, never writes one.
import type { ArenaSceneFrame } from '../../../arena/frame/sceneFrame.ts';
import type { WorldPoint } from '../worldConfig.ts';
import type { NavConfig } from './navTypes.ts';
import { findPath } from './pathfinder.ts';
import { MIN_STAGE_DISTANCE, poolSlots } from './slots.ts';
import type { Pool, Slot } from './slots.ts';

export type ActorKind = 'specter' | 'task';
export type Seat = { id: string; kind: ActorKind; slotId: string; pool: Pool; point: WorldPoint };

/**
 * One reserved space per Bot and task pair. `staged` means a path joins the two seats and they are far enough apart along it.
 * `list-only` means one side has no seat, so the task is reached through the compact list. `no-route` means both are seated but
 * no walkable path joins them: both stay where they are.
 */
export type Reservation = {
  key: string;
  bindingId: string;
  taskId: string;
  status: 'staged' | 'list-only' | 'no-route' | 'too-close';
  routeDistance: number | null;
};

export type Assignment = {
  revision: NavConfig['revision'];
  seats: ReadonlyMap<string, Seat>;
  /** Ids with no seat (the pools are full). They stay in the authoritative list and the compact list. Sorted. */
  listOnly: readonly string[];
  reservations: readonly Reservation[];
};

const byId = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
export const pairKey = (bindingId: string, taskId: string) => `${bindingId}|${taskId}`;

function pairsOf(frame: ArenaSceneFrame): { bindingId: string; taskId: string }[] {
  const botIds = new Set(frame.specters.map((specter) => specter.bindingId));
  const taskIds = new Set(frame.tasks.map((task) => task.taskId));
  const pairs = new Map<string, { bindingId: string; taskId: string }>();
  for (const specter of frame.specters) for (const taskId of specter.engagedTaskIds) if (taskIds.has(taskId)) pairs.set(pairKey(specter.bindingId, taskId), { bindingId: specter.bindingId, taskId });
  for (const task of frame.tasks) for (const bindingId of task.engagedBy) if (botIds.has(bindingId)) pairs.set(pairKey(bindingId, task.taskId), { bindingId, taskId: task.taskId });
  return [...pairs.values()].sort((a, b) => byId(pairKey(a.bindingId, a.taskId), pairKey(b.bindingId, b.taskId)));
}

/**
 * Seats actors in slots. Input order never matters (ids are sorted first). An actor that was seated before keeps its slot while the
 * slot is still valid; newcomers take the lowest free slot, engaged ones first. A poll that changes nothing therefore changes nothing.
 */
function seat(config: NavConfig, kind: ActorKind, ids: readonly string[], engaged: ReadonlySet<string>, pools: readonly Pool[], previous: Assignment | undefined): { seats: Seat[]; unseated: string[] } {
  const slots: Slot[] = pools.flatMap((pool) => poolSlots(config, pool));
  const byslot = new Map(slots.map((slot) => [slot.id, slot]));
  const taken = new Set<string>();
  const seats = new Map<string, Seat>();
  const place = (id: string, slot: Slot) => {
    taken.add(slot.id);
    seats.set(id, { id, kind, slotId: slot.id, pool: slot.pool, point: slot.point });
  };
  for (const id of ids) {
    const before = previous?.revision.routes === config.revision.routes && previous.revision.obstacles === config.revision.obstacles ? previous.seats.get(id) : undefined;
    const slot = before === undefined ? undefined : byslot.get(before.slotId);
    if (slot !== undefined && !taken.has(slot.id)) place(id, slot);
  }
  const waiting = ids.filter((id) => !seats.has(id));
  const ordered = [...waiting.filter((id) => engaged.has(id)), ...waiting.filter((id) => !engaged.has(id))];
  const free = slots.filter((slot) => !taken.has(slot.id));
  const unseated: string[] = [];
  for (const id of ordered) {
    const slot = free.shift();
    if (slot === undefined) unseated.push(id);
    else place(id, slot);
  }
  return { seats: [...seats.values()], unseated };
}

export function assignSlots(config: NavConfig, frame: ArenaSceneFrame, previous?: Assignment): Assignment {
  const bots = frame.specters.filter((specter) => specter.placement !== null).map((specter) => specter.bindingId).sort(byId);
  const tasks = frame.tasks.filter((task) => task.placement !== null).map((task) => task.taskId).sort(byId);
  const pairs = pairsOf(frame);
  const botSeats = seat(config, 'specter', bots, new Set(pairs.map((pair) => pair.bindingId)), ['ally', 'grove'], previous);
  const taskSeats = seat(config, 'task', tasks, new Set(pairs.map((pair) => pair.taskId)), ['foe'], previous);
  const seats = new Map([...botSeats.seats, ...taskSeats.seats].map((entry) => [entry.id, entry]));

  const reservations = pairs.map((pair): Reservation => {
    const key = pairKey(pair.bindingId, pair.taskId);
    const bot = seats.get(pair.bindingId);
    const task = seats.get(pair.taskId);
    if (bot === undefined || task === undefined) return { key, ...pair, status: 'list-only', routeDistance: null };
    const path = findPath(config, bot.point, task.point);
    if (path === null) return { key, ...pair, status: 'no-route', routeDistance: null };
    return { key, ...pair, status: path.length >= MIN_STAGE_DISTANCE ? 'staged' : 'too-close', routeDistance: path.length };
  });
  return { revision: config.revision, seats, listOnly: [...botSeats.unseated, ...taskSeats.unseated].sort(byId), reservations };
}
