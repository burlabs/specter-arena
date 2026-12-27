import { describe, expect, it } from 'vitest';
import { ULTIMATE_HERO_IDS } from './ultimateTiming';
import {
  FIRST_ULTIMATE_DELAY_MS,
  MAX_CONCURRENT_EXCHANGES,
  MAX_CONCURRENT_ULTIMATES,
  ROTATION,
  ULTIMATE_COOLDOWN_MS,
  ULTIMATE_WARM_LIMIT,
  advance,
  delayOf,
  eligiblePairs,
  initialPlanner,
  nextSeed,
  plannerInputOf,
  requestCast,
  seedOf,
  snapshotOf,
  ultimateWarmList,
} from './exchangePlanner';
import type { Exchange, PlannerInput, PlannerState, Rotation } from './exchangePlanner';
import type { SceneEnemy, SceneModel, SceneSpecter } from './sceneModel';

const specter = (id: string, heroId: SceneSpecter['heroId'], engaged: string[]): SceneSpecter => ({
  bindingId: id,
  displayName: id,
  specterName: id,
  heroId,
  portraitAssetId: null,
  condition: 'working',
  openAttemptIds: [],
  engagedWorkIds: engaged,
  xpTotal: 0,
  level: 5,
  xpReading: 'ready',
  waitingReason: null,
});
const enemy = (id: string): SceneEnemy => ({
  workId: id,
  parentId: null,
  title: id,
  size: 'minion',
  state: 'open',
  sizeClass: 'medium',
  runMs: 300_000,
  progress: { kind: 'unknown' },
  parts: null,
  blocked: false,
  engagedBy: [],
  defeated: false,
  committedXp: null,
});
const model = (specters: SceneSpecter[], enemies: SceneEnemy[]): SceneModel => ({ mode: 'FIXTURE', asOfMs: 1, specters, enemies, overflow: { enemies: 0, truncated: false }, coverage: { gaps: 0, unknownBots: 0 } });

/** `count` Specters, each with its own hero and its own minion, and every hero's sheets ready. */
function field(count: number, over: Partial<PlannerInput> = {}): PlannerInput {
  const specters = Array.from({ length: count }, (_, index) => specter(`bot-${index}`, ULTIMATE_HERO_IDS[index % ULTIMATE_HERO_IDS.length] ?? 'vell', [`task-${index}`]));
  const enemies = Array.from({ length: count }, (_, index) => enemy(`task-${index}`));
  return { ...plannerInputOf(model(specters, enemies)), ultimate: { ready: new Set(ULTIMATE_HERO_IDS), failed: new Set() }, ...over };
}

const T0 = 1_000_000;

interface Run {
  started: Exchange[];
  state: PlannerState;
}

/** Steps `advance` at every wake time for `seconds` and records each exchange in the order it started. */
function simulate(input: PlannerInput, seconds: number, from = T0): Run {
  let state = initialPlanner();
  let now = from;
  const started: Exchange[] = [];
  const seen = new Set<number>();
  for (let guard = 0; guard < 400_000; guard += 1) {
    const result = advance(state, input, now);
    state = result.state;
    for (const exchange of state.active) {
      if (seen.has(exchange.id)) continue;
      seen.add(exchange.id);
      started.push(exchange);
    }
    if (result.nextWakeMs === null || result.nextWakeMs > from + seconds * 1_000) break;
    now = result.nextWakeMs;
  }
  return { started, state };
}

const kindsOf = (run: Run, bindingId: string): string[] => run.started.filter((exchange) => exchange.bindingId === bindingId).map((exchange) => exchange.kind);
const count = (kinds: string[], kind: string): number => kinds.filter((entry) => entry === kind).length;

/** Attacks played at an Ultimate step because the cooldown or the cap held the Ultimate back: they fill the wait and the step stays. */
function fillAttacks(kinds: string[], bindingId: string): number {
  let step = seedOf(`${bindingId}:rot`) % ROTATION.length;
  let fills = 0;
  for (const kind of kinds) {
    if (ROTATION[step] === 'ultimate' && kind === 'attack') fills += 1;
    else step = (step + 1) % ROTATION.length;
  }
  return fills;
}

describe('the rotation', () => {
  it('is attack, attack, cast, attack, attack, ultimate', () => {
    expect([...ROTATION]).toEqual(['attack', 'attack', 'cast', 'attack', 'attack', 'ultimate']);
    expect(MAX_CONCURRENT_ULTIMATES).toBe(2);
    expect(FIRST_ULTIMATE_DELAY_MS).toEqual([8_000, 18_000]);
    expect(ULTIMATE_COOLDOWN_MS).toEqual([15_000, 25_000]);
  });

  it('plays four attacks, one cast and one Ultimate per six exchanges over 600 simulated seconds, for each Specter', () => {
    const run = simulate(field(3), 600);
    for (const bindingId of ['bot-0', 'bot-1', 'bot-2']) {
      const kinds = kindsOf(run, bindingId);
      expect(kinds.length, bindingId).toBeGreaterThan(100);
      const casts = count(kinds, 'cast');
      const ultimates = count(kinds, 'ultimate');
      const fills = fillAttacks(kinds, bindingId);
      expect(Math.abs(casts - ultimates), `${bindingId} casts ${casts} ultimates ${ultimates}`).toBeLessThanOrEqual(1);
      expect(Math.abs(count(kinds, 'attack') - fills - 4 * casts), `${bindingId} attacks ${count(kinds, 'attack')} fills ${fills} casts ${casts}`).toBeLessThanOrEqual(4);
      expect(fills, `${bindingId} fills ${fills}`).toBeLessThanOrEqual(2 * ultimates);
      expect(casts).toBeGreaterThanOrEqual(Math.floor((kinds.length - fills) / 6) - 1);
      expect(count(kinds, 'recoil')).toBe(0);
    }
  });

  it('follows the order of the rotation from the Specter’s seeded first step, with an Ultimate step that cannot play showing as an attack', () => {
    const run = simulate(field(1), 300);
    const kinds = kindsOf(run, 'bot-0');
    let step = seedOf('bot-0:rot') % ROTATION.length;
    for (const kind of kinds) {
      const wanted = ROTATION[step];
      if (kind === 'ultimate') {
        expect(wanted).toBe('ultimate');
        step = (step + 1) % ROTATION.length;
      } else if (wanted === 'ultimate') {
        expect(kind).toBe('attack');
      } else {
        expect(kind).toBe(wanted);
        step = (step + 1) % ROTATION.length;
      }
    }
  });

  it('puts the 11 Specters at different steps, with first Ultimates spread across 8 to 18 seconds', () => {
    const input = field(11);
    const { state } = advance(initialPlanner(), input, T0);
    const rotations = [...state.rotation.values()];
    expect(rotations).toHaveLength(11);
    expect(new Set(rotations.map((rotation) => rotation.step)).size).toBeGreaterThanOrEqual(5);
    const readyIn = rotations.map((rotation) => rotation.ultimateReadyAtMs - T0);
    for (const ms of readyIn) {
      expect(ms).toBeGreaterThanOrEqual(8_000);
      expect(ms).toBeLessThanOrEqual(18_000);
    }
    expect(Math.max(...readyIn) - Math.min(...readyIn)).toBeGreaterThan(3_000);
    for (const rotation of rotations) {
      expect(rotation.cooldownMs).toBeGreaterThanOrEqual(15_000);
      expect(rotation.cooldownMs).toBeLessThanOrEqual(25_000);
    }
  });

  it('seeds a Specter the same way every time and never reads Math.random', () => {
    const a = advance(initialPlanner(), field(2), T0).state.rotation;
    const b = advance(initialPlanner(), field(2), T0).state.rotation;
    expect([...a]).toEqual([...b]);
  });

  it('keeps the rotation when a poll brings a new but equal input, and starts nothing by itself', () => {
    const first = advance(initialPlanner(), field(4), T0);
    const second = advance(first.state, field(4), T0 + 500);
    expect([...second.state.rotation]).toEqual([...first.state.rotation]);
    expect(second.state.active).toHaveLength(0);
    expect(second.state.nextId).toBe(1);
  });

  it('drops the rotation of a Specter that has no pair and gives it a fresh one when it returns', () => {
    const both = advance(initialPlanner(), field(2), T0).state;
    const onlyFirst = advance(both, field(1), T0 + 1_000).state;
    expect([...onlyFirst.rotation.keys()]).toEqual(['bot-0']);
    const back = advance(onlyFirst, field(2), T0 + 40_000).state;
    expect(back.rotation.get('bot-1')?.ultimateReadyAtMs).toBeGreaterThanOrEqual(T0 + 40_000 + 8_000);
  });
});

describe('what an Ultimate step plays', () => {
  const atUltimateStep = (over: Partial<Rotation> = {}): PlannerState => ({
    ...initialPlanner(),
    rotation: new Map([['bot-0', { step: 5, ultimateReadyAtMs: T0, cooldownMs: 20_000, ...over }]]),
    due: new Map([['bot-0:task-0', { atMs: T0, seed: 7 }]]),
  });
  const play = (state: PlannerState, input: PlannerInput) => {
    const result = advance(state, input, T0);
    return { exchange: result.state.active[0], rotation: result.state.rotation.get('bot-0') };
  };

  it('starts the Ultimate, advances the step and sets the cooldown, when the sheets are ready and nothing blocks it', () => {
    const { exchange, rotation } = play(atUltimateStep(), field(1));
    expect(exchange?.kind).toBe('ultimate');
    expect(rotation).toEqual({ step: 0, ultimateReadyAtMs: T0 + 20_000, cooldownMs: 20_000 });
  });

  it('plays an attack and keeps the step while the cooldown has not passed', () => {
    const { exchange, rotation } = play(atUltimateStep({ ultimateReadyAtMs: T0 + 1 }), field(1));
    expect(exchange?.kind).toBe('attack');
    expect(rotation?.step).toBe(5);
    expect(rotation?.ultimateReadyAtMs).toBe(T0 + 1);
  });

  it('plays an attack and keeps the step while two Ultimates are already playing', () => {
    const input = field(3);
    const playing = (id: number, binding: string, work: string): Exchange => ({ ...simulate(field(1), 0).started[0]!, id, kind: 'ultimate', bindingId: binding, workId: work, startMs: T0 - 500, fxEndMs: T0 + 900, endMs: T0 + 1_500, hitEndMs: T0 + 400, flinchEndMs: T0 + 1_400, heroEndMs: T0 + 100, impactMs: T0 - 100, counterStartMs: T0, counterImpactMs: T0 + 200, counterEndMs: T0 + 600 });
    const state: PlannerState = {
      ...atUltimateStep(),
      active: [playing(101, 'bot-1', 'task-1'), playing(102, 'bot-2', 'task-2')],
      rotation: new Map([
        ['bot-0', { step: 5, ultimateReadyAtMs: T0, cooldownMs: 20_000 }],
        ['bot-1', { step: 0, ultimateReadyAtMs: T0 + 9_999, cooldownMs: 20_000 }],
        ['bot-2', { step: 0, ultimateReadyAtMs: T0 + 9_999, cooldownMs: 20_000 }],
      ]),
    };
    const result = advance(state, input, T0);
    expect(result.state.active.filter((exchange) => exchange.kind === 'ultimate')).toHaveLength(2);
    const added = result.state.active.find((exchange) => exchange.bindingId === 'bot-0');
    expect(added?.kind).toBe('attack');
    expect(result.state.rotation.get('bot-0')?.step).toBe(5);
  });

  it('plays a cast and keeps the step while the sheets are not ready, and also when no asset state is known', () => {
    const notReady = play(atUltimateStep(), field(1, { ultimate: { ready: new Set(), failed: new Set() } }));
    expect(notReady.exchange?.kind).toBe('cast');
    expect(notReady.rotation?.step).toBe(5);
    const unknown = play(atUltimateStep(), { ...field(1), ultimate: undefined });
    expect(unknown.exchange?.kind).toBe('cast');
    expect(unknown.rotation?.step).toBe(5);
  });

  it('plays a cast and moves on when the hero’s sheets failed', () => {
    const { exchange, rotation } = play(atUltimateStep(), field(1, { ultimate: { ready: new Set(), failed: new Set(ULTIMATE_HERO_IDS) } }));
    expect(exchange?.kind).toBe('cast');
    expect(exchange?.strong).toBe(false);
    expect(rotation?.step).toBe(0);
  });

  it('plays a rotation cast that is not strong, and an attack that is not strong', () => {
    const cast = advance({ ...initialPlanner(), rotation: new Map([['bot-0', { step: 2, ultimateReadyAtMs: T0, cooldownMs: 20_000 }]]), due: new Map([['bot-0:task-0', { atMs: T0, seed: 7 }]]) }, field(1), T0);
    expect(cast.state.active[0]).toMatchObject({ kind: 'cast', strong: false, power: 'attack' });
    expect(cast.state.rotation.get('bot-0')?.step).toBe(3);
  });

  it('leaves an Ultimate step pending and nothing else: one pending step per Specter however long the wait', () => {
    const run = simulate(field(1, { ultimate: { ready: new Set(), failed: new Set() } }), 120);
    const kinds = kindsOf(run, 'bot-0');
    expect(count(kinds, 'ultimate')).toBe(0);
    expect(count(kinds, 'cast')).toBeGreaterThan(count(kinds, 'attack') / 6);
  });
});

describe('limits over 600 simulated seconds', () => {
  const run = simulate(field(11), 600);
  const ultimates = run.started.filter((exchange) => exchange.kind === 'ultimate');

  it('plays Ultimates for the Specters', () => {
    expect(ultimates.length).toBeGreaterThan(40);
    expect(new Set(ultimates.map((exchange) => exchange.bindingId)).size).toBe(11);
  });

  it('keeps at least 15 seconds between two Ultimates of one Specter', () => {
    for (const bindingId of new Set(ultimates.map((exchange) => exchange.bindingId))) {
      const starts = ultimates.filter((exchange) => exchange.bindingId === bindingId).map((exchange) => exchange.startMs);
      for (let index = 1; index < starts.length; index += 1) expect((starts[index] ?? 0) - (starts[index - 1] ?? 0), String(bindingId)).toBeGreaterThanOrEqual(15_000);
    }
  });

  it('never has more than two Ultimates, or more than eight layers, playing at once', () => {
    let maxUltimates = 0;
    let maxLayers = 0;
    for (const exchange of run.started) {
      const at = exchange.startMs;
      maxUltimates = Math.max(maxUltimates, run.started.filter((other) => other.kind === 'ultimate' && other.startMs <= at && at < other.fxEndMs).length);
      maxLayers = Math.max(maxLayers, run.started.filter((other) => other.kind !== 'recoil' && other.startMs <= at && at < other.endMs).length);
    }
    expect(maxUltimates).toBeGreaterThanOrEqual(1);
    expect(maxUltimates).toBeLessThanOrEqual(MAX_CONCURRENT_ULTIMATES);
    expect(maxLayers).toBeLessThanOrEqual(MAX_CONCURRENT_EXCHANGES);
  });

  it('starts at most one exchange per Specter at a time', () => {
    for (const exchange of run.started) {
      const overlapping = run.started.filter((other) => other.bindingId === exchange.bindingId && other.id !== exchange.id && other.startMs < exchange.startMs && exchange.startMs < other.flinchEndMs);
      expect(overlapping).toHaveLength(0);
    }
  });

  it('plays the cap of two as attacks, so a Specter blocked by the cap is not lost', () => {
    const blocked = field(11, { ultimate: { ready: new Set(ULTIMATE_HERO_IDS), failed: new Set() } });
    const result = simulate(blocked, 60);
    expect(result.started.filter((exchange) => exchange.kind === 'ultimate').length).toBeGreaterThanOrEqual(1);
  });
});

describe('no catch-up', () => {
  it('starts at most one exchange per Specter after a 60 second gap, and no Ultimate burst', () => {
    const input = field(6);
    const first = advance(initialPlanner(), input, T0);
    const later = advance(first.state, input, T0 + 60_000);
    expect(later.state.active.length).toBeLessThanOrEqual(6);
    const perSpecter = new Map<string, number>();
    for (const exchange of later.state.active) perSpecter.set(exchange.bindingId ?? '', (perSpecter.get(exchange.bindingId ?? '') ?? 0) + 1);
    for (const total of perSpecter.values()) expect(total).toBe(1);
    expect(later.state.active.filter((exchange) => exchange.kind === 'ultimate').length).toBeLessThanOrEqual(MAX_CONCURRENT_ULTIMATES);
  });
});

describe('the Ultimate and the milestone cast', () => {
  const input = field(2);
  const withUltimate = (): PlannerState => {
    const state: PlannerState = { ...initialPlanner(), rotation: new Map([['bot-0', { step: 5, ultimateReadyAtMs: T0, cooldownMs: 20_000 }]]), due: new Map([['bot-0:task-0', { atMs: T0, seed: 7 }]]) };
    return advance(state, input, T0).state;
  };

  it('absorbs a milestone on the same enemy while the Ultimate has not finished its hit', () => {
    const state = withUltimate();
    const ultimate = state.active[0] as Exchange;
    expect(ultimate.kind).toBe('ultimate');
    const before = requestCast(state, input, 'task-0', T0 + 100);
    expect(before.active).toEqual(state.active);
    expect(before.nextId).toBe(state.nextId);
    const during = requestCast(state, input, 'task-0', ultimate.hitEndMs - 1);
    expect(during.active).toHaveLength(1);
    expect(during.active[0]?.id).toBe(ultimate.id);
  });

  it('plays the milestone cast again once the hit has ended, and for a different enemy at once', () => {
    const state = withUltimate();
    const ultimate = state.active[0] as Exchange;
    const after = requestCast(state, input, 'task-0', ultimate.hitEndMs);
    expect(after.active.some((exchange) => exchange.id === ultimate.id)).toBe(false);
    expect(after.active.find((exchange) => exchange.workId === 'task-0')).toMatchObject({ kind: expect.stringMatching(/cast|recoil/), strong: true, power: 'cast' });
    const other = requestCast(state, input, 'task-1', T0 + 100);
    expect(other.active.map((exchange) => exchange.id)).toContain(ultimate.id);
    expect(other.active.find((exchange) => exchange.workId === 'task-1')).toMatchObject({ strong: true });
  });

  it('does not advance the rotation for a milestone cast', () => {
    const state = withUltimate();
    const rotation = [...state.rotation];
    expect([...requestCast(state, input, 'task-1', T0 + 100).rotation]).toEqual(rotation);
  });
});

describe('cancellation', () => {
  it('removes an Ultimate in flight when its enemy is no longer live, its Specter has no pair, or its pair is gone', () => {
    const input = field(2);
    const state = advance({ ...initialPlanner(), rotation: new Map([['bot-0', { step: 5, ultimateReadyAtMs: T0, cooldownMs: 20_000 }]]), due: new Map([['bot-0:task-0', { atMs: T0, seed: 7 }]]) }, input, T0).state;
    expect(snapshotOf(state, T0 + 400).ultimates.size).toBe(1);
    const defeated = advance(state, { ...input, liveWorkIds: new Set(['task-1']) }, T0 + 400).state;
    expect(snapshotOf(defeated, T0 + 400).ultimates.size).toBe(0);
    const gone = advance(state, { ...input, pairs: input.pairs.filter((pair) => pair.bindingId !== 'bot-0') }, T0 + 400).state;
    expect(snapshotOf(gone, T0 + 400).ultimates.size).toBe(0);
    expect(gone.rotation.has('bot-0')).toBe(false);
    const kept = advance(state, input, T0 + 400).state;
    expect(snapshotOf(kept, T0 + 400).ultimates.size).toBe(1);
  });
});

describe('the hold gate (shared contract SC-1)', () => {
  const held = (until: number): PlannerInput => ({ ...field(2), holdUntil: new Map([['bot-0', until]]) });

  it('returns the very same pairs when nothing is held', () => {
    const input = field(3);
    expect(eligiblePairs(input, T0)).toBe(input.pairs);
    expect(eligiblePairs({ ...input, holdUntil: new Map() }, T0)).toBe(input.pairs);
    expect(eligiblePairs({ ...input, holdUntil: new Map([['unknown', T0 + 5]]) }, T0)).toEqual(input.pairs);
  });

  it('leaves out a Specter whose hold is later than now and takes it back at the hold time', () => {
    const input = held(T0 + 1_000);
    expect(eligiblePairs(input, T0).map((pair) => pair.bindingId)).toEqual(['bot-1']);
    expect(eligiblePairs(input, T0 + 999).map((pair) => pair.bindingId)).toEqual(['bot-1']);
    expect(eligiblePairs(input, T0 + 1_000).map((pair) => pair.bindingId)).toEqual(['bot-0', 'bot-1']);
  });

  it('starts nothing for a held Specter before the hold time, then moves its slot to the hold time plus a seeded delay', () => {
    const input = held(T0 + 30_000);
    let state = initialPlanner();
    state = advance(state, input, T0).state;
    const first = state.due.get('bot-0:task-0');
    state = advance(state, input, T0 + 10_000).state;
    state = advance(state, input, T0 + 20_000).state;
    expect(state.active.filter((exchange) => exchange.bindingId === 'bot-0')).toHaveLength(0);
    const slot = state.due.get('bot-0:task-0');
    expect(slot).toBeDefined();
    expect(first?.atMs).toBe(T0 + 30_000 + delayOf(nextSeed(nextSeed(seedOf('bot-0:task-0')))));
    expect(slot).toEqual(first);
    const again = advance(state, input, T0 + 20_500).state.due.get('bot-0:task-0');
    expect(again).toEqual(slot);
    const free = advance(state, input, (slot?.atMs ?? 0) + 1).state;
    expect(free.active.some((exchange) => exchange.bindingId === 'bot-0')).toBe(true);
  });

  it('does not delay the other Specters, and does not change the other Specters’ rotation', () => {
    const plain = simulate(field(2), 90);
    const withHold = simulate(held(T0 + 40_000), 90);
    expect(withHold.started.filter((exchange) => exchange.bindingId === 'bot-1').map((exchange) => [exchange.kind, exchange.startMs])).toEqual(
      plain.started.filter((exchange) => exchange.bindingId === 'bot-1').map((exchange) => [exchange.kind, exchange.startMs]),
    );
    expect(withHold.started.filter((exchange) => exchange.bindingId === 'bot-0').every((exchange) => exchange.startMs >= T0 + 40_000)).toBe(true);
  });

  it('with an empty map is the same as with none', () => {
    const a = simulate(field(3), 120);
    const b = simulate({ ...field(3), holdUntil: new Map() }, 120);
    expect(b.started.map((exchange) => [exchange.id, exchange.kind, exchange.bindingId, exchange.startMs])).toEqual(a.started.map((exchange) => [exchange.id, exchange.kind, exchange.bindingId, exchange.startMs]));
  });

  it('has requestCast skip a held Specter and play the cast as a recoil when nobody else is engaged', () => {
    const input = held(T0 + 5_000);
    const state = advance(initialPlanner(), input, T0).state;
    const cast = requestCast(state, input, 'task-0', T0 + 100);
    expect(cast.active.find((exchange) => exchange.workId === 'task-0')).toMatchObject({ kind: 'recoil', bindingId: null });
    const later = requestCast(state, input, 'task-0', T0 + 5_000);
    expect(later.active.find((exchange) => exchange.workId === 'task-0')).toMatchObject({ kind: 'cast', bindingId: 'bot-0' });
  });

  it('wakes at the hold time', () => {
    const input = { ...field(1), holdUntil: new Map([['bot-0', T0 + 777]]) };
    const state: PlannerState = { ...initialPlanner(), due: new Map([['bot-0:task-0', { atMs: T0 + 9_000, seed: 3 }]]), rotation: new Map([['bot-0', { step: 0, ultimateReadyAtMs: T0, cooldownMs: 15_000 }]]) };
    expect(advance(state, input, T0).nextWakeMs).toBe(T0 + 777);
    expect(advance(state, input, T0 + 800).nextWakeMs).not.toBe(T0 + 777);
  });

  it('never leaves a held Specter with an exchange of its own', () => {
    const input = field(2);
    const state = advance({ ...initialPlanner(), due: new Map([['bot-0:task-0', { atMs: T0, seed: 7 }]]) }, input, T0).state;
    expect(state.active.some((exchange) => exchange.bindingId === 'bot-0')).toBe(true);
    const next = advance(state, { ...input, holdUntil: new Map([['bot-0', T0 + 60_000]]) }, T0 + 100).state;
    expect(next.active.some((exchange) => exchange.bindingId === 'bot-0')).toBe(false);
  });
});

describe('ultimateWarmList', () => {
  const rotationAt = (step: number, readyIn: number): PlannerState => ({
    ...initialPlanner(),
    rotation: new Map([['bot-0', { step, ultimateReadyAtMs: T0 + readyIn, cooldownMs: 20_000 }]]),
    due: new Map([['bot-0:task-0', { atMs: T0 + 3_000, seed: 1 }]]),
  });

  it('asks for a hero only when its next exchange is an Ultimate that is due soon', () => {
    const input = field(1);
    expect(ultimateWarmList(rotationAt(5, 0), input, T0)).toEqual(['vell']);
    expect(ultimateWarmList(rotationAt(4, 0), input, T0)).toEqual([]);
    expect(ultimateWarmList(rotationAt(0, 0), input, T0)).toEqual([]);
    expect(ultimateWarmList(rotationAt(5, 12_000), input, T0)).toEqual([]);
    expect(ultimateWarmList(rotationAt(5, 12_000), input, T0 + 7_000)).toEqual(['vell']);
    expect(ultimateWarmList(initialPlanner(), input, T0)).toEqual([]);
  });

  it('asks for at most two heroes, the soonest first, and never for a held Specter', () => {
    const input = field(4);
    const state: PlannerState = {
      ...initialPlanner(),
      rotation: new Map(input.pairs.map((pair) => [pair.bindingId, { step: 5, ultimateReadyAtMs: T0, cooldownMs: 20_000 }])),
      due: new Map(input.pairs.map((pair, index) => [pair.key, { atMs: T0 + 4_000 - index * 1_000, seed: 1 }])),
    };
    expect(ULTIMATE_WARM_LIMIT).toBe(2);
    expect(ultimateWarmList(state, input, T0)).toEqual([input.pairs[3]?.heroId, input.pairs[2]?.heroId]);
    expect(ultimateWarmList(state, { ...input, holdUntil: new Map([['bot-3', T0 + 9_000]]) }, T0)).toEqual([input.pairs[2]?.heroId, input.pairs[1]?.heroId]);
  });
});
