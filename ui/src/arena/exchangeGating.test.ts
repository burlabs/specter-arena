import { describe, expect, it } from 'vitest';
import { resolveAbilities } from './abilityEligibility';
import { ULTIMATE_HERO_IDS } from './ultimateTiming';
import { advance, build, eligibilityModeOf, initialPlanner, pairsOf, plannerInputOf, requestCast, ultimateWarmList } from './exchangePlanner';
import type { Exchange, PlannerInput, PlannerState, Rotation } from './exchangePlanner';
import type { SceneEnemy, SceneModel, SceneSpecter } from './sceneModel';
import type { XpReading } from './sceneModel';

const T0 = 1_000_000;
const ALL_READY = { ready: new Set<string>(ULTIMATE_HERO_IDS), failed: new Set<string>() };

const specter = (id: string, level: number, over: Partial<SceneSpecter> = {}): SceneSpecter => ({
  bindingId: id, displayName: id, specterName: id, heroId: 'vell', portraitAssetId: null, condition: 'working', openAttemptIds: [], engagedWorkIds: [`task-${id}`], xpTotal: 0, level, xpReading: 'ready', waitingReason: null, ...over,
});
const enemy = (id: string): SceneEnemy => ({
  workId: id, parentId: null, title: id, size: 'minion', state: 'open', sizeClass: 'medium', runMs: 300_000, progress: { kind: 'unknown' }, parts: null, blocked: false, engagedBy: [], defeated: false, committedXp: null,
});
const sceneOf = (specters: SceneSpecter[], mode: SceneModel['mode'] = 'FIXTURE'): SceneModel => ({
  mode, asOfMs: 1, specters, enemies: specters.flatMap((s) => s.engagedWorkIds).map(enemy), overflow: { enemies: 0, truncated: false }, coverage: { gaps: 0, unknownBots: 0 },
});
const inputOf = (specters: SceneSpecter[], over: Partial<PlannerInput> = {}, mode: SceneModel['mode'] = 'FIXTURE'): PlannerInput => ({ ...plannerInputOf(sceneOf(specters, mode)), ultimate: ALL_READY, ...over });

/** Runs the planner one exchange at a time for `bindingId` and returns the kinds it started. */
function playedBy(input: PlannerInput, bindingId: string, count: number, rotation: Partial<Rotation> = {}): string[] {
  const pair = input.pairs.find((p) => p.bindingId === bindingId);
  if (pair === undefined) throw new Error('no pair');
  let state: PlannerState = {
    ...initialPlanner(),
    rotation: new Map(input.pairs.map((each) => [each.bindingId, { step: 0, ultimateReadyAtMs: T0, cooldownMs: 1, ...(each.bindingId === bindingId ? rotation : {}) }])),
    due: new Map(input.pairs.map((each) => [each.key, { atMs: T0, seed: 7 }])),
  };
  const kinds: string[] = [];
  let now = T0;
  while (kinds.length < count) {
    const seen = state.nextId;
    const result = advance(state, input, now);
    state = result.state;
    for (const started of state.active) if (started.id >= seen && started.bindingId === bindingId) kinds.push(started.kind);
    now = result.nextWakeMs ?? now + 1_000;
    if (now > T0 + 3_600_000) break;
  }
  return kinds;
}

describe('rotations by level', () => {
  it('plays only Attack at level 1', () => {
    expect(new Set(playedBy(inputOf([specter('a', 1)]), 'a', 12))).toEqual(new Set(['attack']));
  });
  it.each([2, 4])('plays attack, attack, cast at level %i, never an Ultimate', (level) => {
    expect(playedBy(inputOf([specter('a', level)]), 'a', 6)).toEqual(['attack', 'attack', 'cast', 'attack', 'attack', 'cast']);
  });
  it.each([5, 9])('plays the six-step rotation with the Ultimate at level %i', (level) => {
    expect(playedBy(inputOf([specter('a', level)]), 'a', 6)).toEqual(['attack', 'attack', 'cast', 'attack', 'attack', 'ultimate']);
  });
  it('skips the Exalted slot at level 10 and plays nothing in its place', () => {
    const kinds = playedBy(inputOf([specter('a', 10)]), 'a', 16);
    expect(kinds.slice(0, 8)).toEqual(['attack', 'attack', 'cast', 'attack', 'ultimate', 'attack', 'cast', 'attack']);
    expect(kinds.slice(8, 11)).toEqual(['attack', 'attack', 'cast']);
    expect(kinds).not.toContain('exalted');
  });
  it('builds an Exalted request as a hero-less recoil with no effect', () => {
    const pair = pairsOf(sceneOf([specter('a', 10)]))[0] ?? null;
    const exchange: Exchange = build(1, 'exalted', pair, 'task-a', 'patchling', T0, false);
    expect(exchange).toMatchObject({ kind: 'recoil', bindingId: null, heroId: null, power: 'attack' });
  });
  it('keeps the rotation position when the level rises', () => {
    const low = inputOf([specter('a', 1)]);
    const high = inputOf([specter('a', 5)]);
    const first = advance({ ...initialPlanner(), due: new Map([['a:task-a', { atMs: T0, seed: 7 }]]), rotation: new Map([['a', { step: 2, ultimateReadyAtMs: T0, cooldownMs: 1 }]]) }, low, T0);
    expect(first.state.active[0]?.kind).toBe('attack');
    expect(first.state.rotation.get('a')?.step).toBe(0);
    const second = advance({ ...first.state, active: [], due: new Map([['a:task-a', { atMs: T0 + 10_000, seed: 7 }]]) }, high, T0 + 10_000);
    expect(second.state.active[0]?.kind).toBe('attack');
  });
});

describe('unknown and failed XP', () => {
  it.each<XpReading>(['loading', 'failed'])('plays Attack only when XP is %s, even when the placeholder level is high', (xpReading) => {
    const input = inputOf([specter('a', 10, { xpReading })]);
    expect(new Set(playedBy(input, 'a', 12))).toEqual(new Set(['attack']));
  });
});

describe('two Bots wearing the same Specter', () => {
  it('gives each its own rotation by bindingId', () => {
    const input = inputOf([specter('low', 1), specter('high', 6)]);
    expect(new Set(playedBy(input, 'low', 8))).toEqual(new Set(['attack']));
    expect(playedBy(input, 'high', 6)).toContain('ultimate');
    expect(input.pairs.map((pair) => pair.heroId)).toEqual(['vell', 'vell']);
  });
});

describe('fallback paths', () => {
  const ultimateStep: Partial<Rotation> = { step: 5 };
  it('plays a cast, not an Ultimate, when the hero’s sheets failed at level 5', () => {
    const input = inputOf([specter('a', 5)], { ultimate: { ready: new Set(), failed: new Set(['vell']) } });
    expect(playedBy(input, 'a', 1, ultimateStep)).toEqual(['cast']);
  });
  it('plays a cast while sheets are not ready at level 5 (unlocked but missing asset)', () => {
    const input = inputOf([specter('a', 5)], { ultimate: { ready: new Set(), failed: new Set() } });
    expect(playedBy(input, 'a', 1, ultimateStep)).toEqual(['cast']);
  });
  it('plays a cast when no asset state is known at level 5', () => {
    const input = inputOf([specter('a', 5)], { ultimate: undefined });
    expect(playedBy(input, 'a', 1, ultimateStep)).toEqual(['cast']);
  });
  it('never casts through a missing-Ultimate fallback at level 1: build falls back to Attack', () => {
    const pair = pairsOf(sceneOf([specter('a', 1)]))[0] ?? null;
    expect(build(1, 'ultimate', pair, 'task-a', 'patchling', T0, false).kind).toBe('attack');
    const level2 = pairsOf(sceneOf([specter('a', 2)]))[0] ?? null;
    expect(build(1, 'cast', level2, 'task-a', 'patchling', T0, true).kind).toBe('cast');
  });
  it('plays an attack for an Ultimate step on cooldown, and keeps the step', () => {
    const input = inputOf([specter('a', 5)]);
    const result = advance({ ...initialPlanner(), due: new Map([['a:task-a', { atMs: T0, seed: 7 }]]), rotation: new Map([['a', { step: 5, ultimateReadyAtMs: T0 + 99_000, cooldownMs: 1 }]]) }, input, T0);
    expect(result.state.active[0]?.kind).toBe('attack');
    expect(result.state.rotation.get('a')?.step).toBe(5);
  });
  it('plays a Cast from a level 1 Bot in no path of a long run', () => {
    const input = inputOf([specter('a', 1)], { ultimate: { ready: new Set(), failed: new Set(ULTIMATE_HERO_IDS) } });
    expect(new Set(playedBy(input, 'a', 30))).toEqual(new Set(['attack']));
  });
});

describe('milestone-triggered casts', () => {
  it('lets a level 2 Bot cast', () => {
    const state = requestCast(initialPlanner(), inputOf([specter('a', 2)]), 'task-a', T0);
    expect(state.active[0]).toMatchObject({ kind: 'cast', bindingId: 'a' });
  });
  it('plays a recoil alone for a level 1 Bot', () => {
    const state = requestCast(initialPlanner(), inputOf([specter('a', 1)]), 'task-a', T0);
    expect(state.active[0]).toMatchObject({ kind: 'recoil', bindingId: null, heroId: null });
  });
  it('plays a recoil alone when XP is unknown', () => {
    const state = requestCast(initialPlanner(), inputOf([specter('a', 9, { xpReading: 'failed' })]), 'task-a', T0);
    expect(state.active[0]).toMatchObject({ kind: 'recoil', bindingId: null });
  });
  it('picks the first Bot that may cast, skipping a level 1 Bot that sorts earlier', () => {
    const shared = (id: string, level: number) => specter(id, level, { engagedWorkIds: ['task-shared'] });
    const state = requestCast(initialPlanner(), inputOf([shared('a', 1), shared('b', 3)]), 'task-shared', T0);
    expect(state.active[0]).toMatchObject({ kind: 'cast', bindingId: 'b' });
  });
  it('keeps the enemy’s size when the only engaged Bot cannot cast', () => {
    const big = { ...sceneOf([specter('a', 1)]), enemies: [{ ...enemy('task-a'), size: 'encounter' as const }] };
    const state = requestCast(initialPlanner(), { ...plannerInputOf(big), ultimate: ALL_READY }, 'task-a', T0);
    expect(state.active[0]).toMatchObject({ kind: 'recoil', minionType: 'patchbrute' });
  });
});

describe('warm and preload selection', () => {
  const dueUltimate = (bindingId: string, rotation: Rotation): PlannerState => ({
    ...initialPlanner(),
    due: new Map([[`${bindingId}:task-${bindingId}`, { atMs: T0 + 1_000, seed: 7 }]]),
    rotation: new Map([[bindingId, rotation]]),
  });
  it('asks for sheets for a level 5 Bot on its Ultimate step', () => {
    const input = inputOf([specter('a', 5)]);
    expect(ultimateWarmList(dueUltimate('a', { step: 5, ultimateReadyAtMs: T0, cooldownMs: 1 }), input, T0)).toEqual(['vell']);
  });
  it('never asks for sheets for a level 1 or level 4 Bot', () => {
    for (const level of [1, 4]) {
      const input = inputOf([specter('a', level)]);
      expect(ultimateWarmList(dueUltimate('a', { step: 5, ultimateReadyAtMs: T0, cooldownMs: 1 }), input, T0)).toEqual([]);
    }
  });
  it('never asks for sheets in a recap or while XP is unknown', () => {
    const recap = inputOf([specter('a', 9)], {}, 'RECORDED');
    expect(ultimateWarmList(dueUltimate('a', { step: 5, ultimateReadyAtMs: T0, cooldownMs: 1 }), recap, T0)).toEqual([]);
    const unknown = inputOf([specter('a', 9, { xpReading: 'loading' })]);
    expect(ultimateWarmList(dueUltimate('a', { step: 5, ultimateReadyAtMs: T0, cooldownMs: 1 }), unknown, T0)).toEqual([]);
  });
});

describe('recap', () => {
  it('resolves a recorded scene in recap mode and plays Attack only, whatever level the scene carries', () => {
    expect(eligibilityModeOf(sceneOf([], 'RECORDED'))).toBe('recap');
    expect(eligibilityModeOf(sceneOf([], 'FIXTURE'))).toBe('live');
    const input = inputOf([specter('a', 10, { xpReading: 'ready' })], {}, 'RECORDED');
    expect(new Set(playedBy(input, 'a', 15))).toEqual(new Set(['attack']));
  });
});

describe('pause and resume', () => {
  it('keeps each Bot’s level gate after the planner is forgotten and restarted', () => {
    const input = inputOf([specter('a', 1)]);
    const first = advance(initialPlanner(), input, T0 + 10_000);
    const resumed = advance(initialPlanner(), input, T0 + 500_000);
    expect(first.state.active).toHaveLength(0);
    expect(resumed.state.active).toHaveLength(0);
    expect(new Set(playedBy(input, 'a', 6))).toEqual(new Set(['attack']));
  });
});

describe('a hero with no Ultimate sheets', () => {
  const noUltimate = (level: number): PlannerInput => {
    const input = inputOf([specter('a', level)]);
    const abilities = resolveAbilities({ bindingId: 'a', level, xpReading: 'ready', mode: 'live', heroId: 'newcomer' });
    return { ...input, pairs: input.pairs.map((pair) => ({ ...pair, abilities })) };
  };
  it('never plays an Ultimate, and plays nothing in its place', () => {
    const kinds = playedBy(noUltimate(5), 'a', 11);
    expect(kinds.slice(0, 5)).toEqual(['attack', 'attack', 'cast', 'attack', 'attack']);
    expect(kinds.slice(5, 8)).toEqual(['attack', 'attack', 'cast']);
    expect(kinds).not.toContain('ultimate');
  });
  it('is never asked for sheets', () => {
    const input = noUltimate(5);
    const state: PlannerState = {
      ...initialPlanner(),
      due: new Map([['a:task-a', { atMs: T0 + 1_000, seed: 7 }]]),
      rotation: new Map([['a', { step: 5, ultimateReadyAtMs: T0, cooldownMs: 1 }]]),
    };
    expect(ultimateWarmList(state, input, T0)).toEqual([]);
  });
});
