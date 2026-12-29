import { describe, expect, it } from 'vitest';
import { EMPTY_SNAPSHOT } from '../exchangePlanner';
import type { ExchangeSnapshot } from '../exchangePlanner';
import { placeHeroes } from '../heroPlacement';
import { assignFans, assignSlots, blockedSlots, fanTaskPoints, placeScene, slotIdsOf } from '../sceneLayout';
import { buildSceneModel } from '../sceneModel';
import type { SceneModel } from '../sceneModel';
import { NOW, botOf, creditedOf, inputsOf, specterOf, taskOf, xpOf } from '../testData';
import { buildSceneFrame, entityOfSelection, selectionOfEntity } from './sceneFrame';
import type { FrameInputs, FrameMode } from './sceneFrame';

const bots = [botOf(1, { state: 'working' }), botOf(2, { state: 'working' }), botOf(3)];
const twin = (bot: (typeof bots)[number]) => ({ ...specterOf(bot, `Twin ${bot.displayName}`), heroId: 'vell' as const });
const tasks = [taskOf(1, bots[0]!), taskOf(2, bots[1]!), creditedOf(3, bots[2]!)];
const model: SceneModel = buildSceneModel(inputsOf({ roster: bots, specters: bots.map(twin), xp: [xpOf(bots[0]!, 50, 2), xpOf(bots[1]!, 900, 6)], tasks }));

function placementOf(scene: SceneModel) {
  const heroPoints = placeHeroes(new Map(), scene.specters.map((specter) => specter.bindingId));
  const fans = assignFans(new Map(), scene, heroPoints);
  const slots = assignSlots(new Map(), slotIdsOf(scene, fans), undefined, blockedSlots(heroPoints.values(), fanTaskPoints(scene, heroPoints, fans)));
  return placeScene(scene, slots, heroPoints, fans);
}

const placement = placementOf(model);
const inputs = (mode: FrameMode, extra: Partial<FrameInputs> = {}): FrameInputs => ({ mode, generation: 3, model, placement, selection: null, exchanges: EMPTY_SNAPSHOT, cues: [], clockMs: 1234, animate: true, ...extra });

describe('buildSceneFrame', () => {
  it('builds the same entities, placements and exchanges for live, recap and practice from the same inputs', () => {
    const [live, recap, practice] = (['live', 'recap', 'practice'] as const).map((mode) => buildSceneFrame(inputs(mode)));
    for (const other of [recap!, practice!]) {
      expect(other.specters.map(({ abilities: _abilities, ...rest }) => rest)).toEqual(live!.specters.map(({ abilities: _abilities, ...rest }) => rest));
      expect(other.tasks).toEqual(live!.tasks);
      expect(other.exchanges).toBe(live!.exchanges);
      expect({ ...other, mode: 'live', specters: [] }).toEqual({ ...live, specters: [] });
    }
    expect([live!.mode, recap!.mode, practice!.mode]).toEqual(['live', 'recap', 'practice']);
  });

  it('takes each mode’s FP-40 ability eligibility from the one resolver', () => {
    const state = (mode: FrameMode, index: number, id: 'cast' | 'ultimate') => buildSceneFrame(inputs(mode)).specters[index]!.abilities.statuses.find((status) => status.id === id)!.state;
    expect([state('live', 1, 'ultimate'), state('live', 0, 'ultimate'), state('live', 0, 'cast')]).toEqual(['available', 'locked', 'available']);
    expect(state('recap', 1, 'ultimate')).toBe('unavailable');
    expect(state('practice', 0, 'ultimate')).toBe('available');
  });

  it('keys specters by bindingId and tasks by task id, and keeps source time apart from clock time', () => {
    const frame = buildSceneFrame(inputs('live'));
    expect(frame.specters.map((specter) => specter.bindingId)).toEqual(bots.map((bot) => bot.bindingId).sort());
    expect(frame.tasks.map((task) => task.taskId)).toEqual(model.enemies.map((enemy) => enemy.workId));
    expect(frame.specters[0]!.engagedTaskIds).toEqual(model.specters[0]!.engagedWorkIds);
    expect(frame).toMatchObject({ generation: 3, sourceAsOfMs: NOW, clockMs: 1234, map: { width: 1672, height: 941 } });
    expect(frame.sourceAsOfMs).not.toBe(frame.clockMs);
  });

  it('keeps ids stable when the frame is rebuilt for another renderer', () => {
    const first = buildSceneFrame(inputs('live'));
    const second = buildSceneFrame(inputs('live', { generation: 9, clockMs: 99_000 }));
    expect(second.specters.map((specter) => specter.bindingId)).toEqual(first.specters.map((specter) => specter.bindingId));
    expect(second.tasks.map((task) => task.taskId)).toEqual(first.tasks.map((task) => task.taskId));
    expect(second.specters.map((specter) => specter.placement)).toEqual(first.specters.map((specter) => specter.placement));
  });

  it('keeps two Bots with the same hero separate, with their own levels and spots', () => {
    const frame = buildSceneFrame(inputs('live'));
    const [a, b] = frame.specters;
    expect([a!.heroId, b!.heroId]).toEqual(['vell', 'vell']);
    expect(a!.bindingId).not.toBe(b!.bindingId);
    expect([a!.level, b!.level]).toEqual([2, 6]);
    expect(a!.placement).not.toEqual(b!.placement);
  });

  it('copies placements from the placement it is given and does not invent one', () => {
    const frame = buildSceneFrame(inputs('live', { placement: { specters: new Map(), enemies: new Map() } }));
    expect(frame.specters.every((specter) => specter.placement === null)).toBe(true);
    expect(frame.tasks.every((task) => task.placement === null)).toBe(true);
    const placed = buildSceneFrame(inputs('live'));
    expect(placed.tasks[0]!.placement).toEqual(placement.enemies.get(placed.tasks[0]!.taskId));
  });

  it('reads motion from the planner snapshot, cues and summons, and passes the snapshot through', () => {
    const [a, b] = model.specters;
    const [t1, t2] = model.enemies;
    const exchanges: ExchangeSnapshot = {
      ...EMPTY_SNAPSHOT,
      heroes: new Map([[a!.bindingId, { exchangeId: 1, kind: 'cast', workId: t1!.workId }]]),
      flinches: new Map([[b!.bindingId, { exchangeId: 2, workId: t2!.workId }]]),
      enemies: new Map([[t1!.workId, { exchangeId: 1, strong: false, power: 'cast', impactMs: 5, bindingId: a!.bindingId }]]),
      counters: new Map([[t2!.workId, { exchangeId: 2, bindingId: b!.bindingId }]]),
    };
    const cue = { id: 'cue-1', workId: model.enemies[2]!.workId, bindingId: bots[2]!.bindingId, committedXp: 12, durationMs: 900 };
    const summons = new Map([[a!.bindingId, { bindingId: a!.bindingId, startMs: 10, endMs: 1290 }]]);
    const frame = buildSceneFrame(inputs('live', { exchanges, cues: [cue], summons }));
    expect(frame.specters.map((specter) => specter.motion)).toEqual(['cast', 'flinch', 'idle']);
    expect(frame.tasks.map((task) => task.motion)).toEqual(['hit', 'counter', 'celebrating']);
    expect(frame.specters[0]!.summon).toEqual({ startMs: 10, endMs: 1290 });
    expect(frame.cues).toEqual([{ id: 'cue-1', taskId: cue.workId, bindingId: cue.bindingId, durationMs: 900 }]);
    expect(frame.exchanges).toBe(exchanges);
  });

  it('does not change its inputs', () => {
    const before = JSON.stringify(model);
    buildSceneFrame(inputs('recap'));
    expect(JSON.stringify(model)).toBe(before);
  });
});

describe('selection helpers', () => {
  const frame = buildSceneFrame(inputs('live'));
  it('maps an entity id to the selection the Arena already uses', () => {
    expect(selectionOfEntity(frame, bots[0]!.bindingId)).toEqual({ kind: 'specter', bindingId: bots[0]!.bindingId });
    expect(selectionOfEntity(frame, tasks[0]!.taskId)).toEqual({ kind: 'work', workId: tasks[0]!.taskId });
    expect(selectionOfEntity(frame, 'unknown')).toBeNull();
    expect(selectionOfEntity(frame, null)).toBeNull();
  });

  it('round-trips a selection through its entity id', () => {
    for (const selection of [{ kind: 'specter', bindingId: bots[1]!.bindingId }, { kind: 'work', workId: tasks[1]!.taskId }] as const) {
      expect(selectionOfEntity(frame, entityOfSelection(selection))).toEqual(selection);
    }
    expect(entityOfSelection(null)).toBeNull();
  });
});
