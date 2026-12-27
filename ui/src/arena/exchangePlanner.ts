import { MINION_DURATIONS_MS } from './AnimatedMinion';
import { ROTATION_L5, canPlay, resolveAbilities, rotationOf } from './abilityEligibility';
import type { AbilityResolution, EligibilityMode } from './abilityEligibility';
import type { AbilitySlotId } from '../specters/abilitySlots';
import type { MinionType } from './AnimatedMinion';
import { COUNTER_GAP_MS, FLINCH_MS, MINION_COUNTER, RECOIL_ONLY_IMPACT_MS, combatTimingOf } from './heroCombat';
import type { SceneModel } from './sceneModel';
import { ULTIMATE_GESTURE_TAIL_MS, ultimateImpactMs, ultimateTimingOf, ultimateTotalMs } from './ultimateTiming';

/** Field-wide cap on exchanges that draw a hero effect layer. A milestone recoil with no layer does not count. */
export const MAX_CONCURRENT_EXCHANGES = 8;
/** At most this many Ultimates play at the same time; they count inside `MAX_CONCURRENT_EXCHANGES`. */
export const MAX_CONCURRENT_ULTIMATES = 2;
/** The level 5 to 9 rotation: about 67% attacks, 17% casts and 17% Ultimates. Lower and higher levels use the rotations in `abilityEligibility`. */
export const ROTATION = ROTATION_L5;
/** A Specter's first Ultimate is ready this long after the planner first sees it, seeded per Specter. */
export const FIRST_ULTIMATE_DELAY_MS = [8_000, 18_000] as const;
/** After an Ultimate, the same Specter's next one is not ready for this long, seeded per Specter. */
export const ULTIMATE_COOLDOWN_MS = [15_000, 25_000] as const;
/** A Specter whose Ultimate is due within this long gets its sheets warmed ahead, and at most this many heroes at a time. */
export const ULTIMATE_WARM_LEAD_MS = 6_000;
export const ULTIMATE_WARM_LIMIT = 2;
export const CADENCE_MIN_MS = 2_500;
export const CADENCE_MAX_MS = 4_000;
/** A second hero waits this long after the first one's exchange on the same enemy has ended. */
export const TURN_GAP_MS = 300;

/**
 * A hero attack, a hero cast (a milestone was seen), a hero Ultimate or a recoil with nobody to cast it. All are decorative:
 * they read facts the scene model already holds and write nothing anywhere.
 */
export type ExchangeKind = 'attack' | 'cast' | 'ultimate' | 'exalted' | 'recoil';

/** What the minion reacts to; it sets how hard the recoil is. */
export type Power = 'attack' | 'cast' | 'ultimate';

/** One (hero, enemy) pairing that may attack: the hero is working and the enemy is on the field with an open attempt. */
export interface Pair {
  key: string;
  bindingId: string;
  heroId: string;
  workId: string;
  minionType: MinionType;
  /** What this Specter's Bot may play, from the one resolver. Every path that starts a hero exchange reads it. */
  abilities: AbilityResolution;
}

export interface Exchange {
  id: number;
  /** Never `exalted`: no Exalted animation exists, so an Exalted request is built as a recoil. */
  kind: Exclude<ExchangeKind, 'exalted'>;
  /** Null for a recoil with no hero. */
  bindingId: string | null;
  heroId: string | null;
  workId: string;
  minionType: MinionType;
  /** All times are on the planner clock (`Date.now()` in the hook). */
  startMs: number;
  impactMs: number;
  heroEndMs: number;
  /** The minion's hit reaction runs from `impactMs` to here. */
  hitEndMs: number;
  /** The minion strikes back from `counterStartMs`; its strike lands at `counterImpactMs` and the hero flinches until `flinchEndMs`. All equal `endMs` for a recoil with no hero, which has no counter. */
  counterStartMs: number;
  counterImpactMs: number;
  counterEndMs: number;
  flinchEndMs: number;
  endMs: number;
  strong: boolean;
  power: Power;
  /** When the hero effect layer is gone: the end of the last Ultimate phase, or `heroEndMs` for every other kind. */
  fxEndMs: number;
}

interface Due {
  atMs: number;
  seed: number;
}

/** Where one Specter is in its rotation (an index into the rotation its level allows), and when its next Ultimate may start. */
export interface Rotation {
  step: number;
  ultimateReadyAtMs: number;
  cooldownMs: number;
}

export interface PlannerState {
  nextId: number;
  due: ReadonlyMap<string, Due>;
  active: readonly Exchange[];
  /** Enemy id to the time its last exchange ended plus the turn gap. */
  enemyFreeAtMs: ReadonlyMap<string, number>;
  /** Binding id to its place in the rotation. Kept across polls, dropped when the Specter has no pair. */
  rotation: ReadonlyMap<string, Rotation>;
}

export interface PlannerInput {
  pairs: readonly Pair[];
  /** Enemies on the field that are not defeated. */
  liveWorkIds: ReadonlySet<string>;
  /** Binding id to a time on the planner clock before which that Specter starts no decorative combat (shared contract SC-1). Absent means none. */
  holdUntil?: ReadonlyMap<string, number>;
  /** The heroes whose five sheets are decoded and the heroes whose sheets failed. Absent means none is ready. */
  ultimate?: { ready: ReadonlySet<string>; failed: ReadonlySet<string> };
}

export const initialPlanner = (): PlannerState => ({ nextId: 1, due: new Map(), active: [], enemyFreeAtMs: new Map(), rotation: new Map() });

/** FNV-1a, 32 bit. Same seed function the export uses, so one pair always gets the same jitter sequence. */
export function seedOf(value: string): number {
  let hash = 2_166_136_261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16_777_619);
  }
  return hash >>> 0 || 1;
}

/** One step of the export's linear congruential generator. */
export function nextSeed(seed: number): number {
  return (Math.imul(seed >>> 0, 1_664_525) + 1_013_904_223) >>> 0;
}

/** Cadence delay for a seed, 2,500 to 4,000 ms inclusive. */
export const delayOf = (seed: number): number => CADENCE_MIN_MS + Math.floor((seed / 4_294_967_296) * (CADENCE_MAX_MS - CADENCE_MIN_MS + 1));

const minionTypeOf = (size: 'minion' | 'encounter'): MinionType => (size === 'encounter' ? 'patchbrute' : 'patchling');

/** Working heroes with a known timing row and an engaged, live enemy. `waiting`, `settled` and `unknown` heroes never attack. */
export function pairsOf(model: SceneModel, mode: EligibilityMode = 'live'): Pair[] {
  const live = new Map(model.enemies.filter((enemy) => !enemy.defeated).map((enemy) => [enemy.workId, enemy]));
  const pairs: Pair[] = [];
  for (const specter of model.specters) {
    if (specter.condition !== 'working' || specter.heroId === null || combatTimingOf(specter.heroId) === null) continue;
    const abilities = resolveAbilities({ bindingId: specter.bindingId, level: specter.level, xpReading: specter.xpReading, mode, heroId: specter.heroId });
    for (const workId of specter.engagedWorkIds) {
      const enemy = live.get(workId);
      if (enemy !== undefined) pairs.push({ key: `${specter.bindingId}:${workId}`, bindingId: specter.bindingId, heroId: specter.heroId, workId, minionType: minionTypeOf(enemy.size), abilities });
    }
  }
  return pairs;
}

/** A recorded scene has no historical level, so it resolves in `recap` mode and its Specters attack only. */
export const eligibilityModeOf = (model: SceneModel): EligibilityMode => (model.mode === 'RECORDED' ? 'recap' : 'live');

export const plannerInputOf = (model: SceneModel): PlannerInput => ({
  pairs: pairsOf(model, eligibilityModeOf(model)),
  liveWorkIds: new Set(model.enemies.filter((enemy) => !enemy.defeated).map((enemy) => enemy.workId)),
});

const layerCount = (active: readonly Exchange[]): number => active.filter((exchange) => exchange.kind !== 'recoil').length;

const ultimatesPlaying = (active: readonly Exchange[], nowMs: number): number => active.filter((exchange) => exchange.kind === 'ultimate' && nowMs < exchange.fxEndMs).length;

const heldUntil = (input: PlannerInput, bindingId: string): number => input.holdUntil?.get(bindingId) ?? 0;

/**
 * The pairs that may start an exchange at `nowMs`: every pair whose Specter is not held (shared contract SC-1). Each path that
 * starts a hero exchange takes its candidates from here. With no hold it is `input.pairs` itself.
 */
export function eligiblePairs(input: PlannerInput, nowMs: number): readonly Pair[] {
  if (input.holdUntil === undefined || input.holdUntil.size === 0) return input.pairs;
  return input.pairs.filter((pair) => heldUntil(input, pair.bindingId) <= nowMs);
}

/** A new Specter's place in the rotation: a seeded step, first-ready time and cooldown, so Specters are not in step. */
function newRotation(bindingId: string, nowMs: number): Rotation {
  const first = seedOf(`${bindingId}:rot`);
  const delaySeed = nextSeed(first);
  const cooldownSeed = nextSeed(delaySeed);
  const [firstMin, firstMax] = FIRST_ULTIMATE_DELAY_MS;
  const [coolMin, coolMax] = ULTIMATE_COOLDOWN_MS;
  return {
    step: first % ROTATION.length,
    ultimateReadyAtMs: nowMs + firstMin + (delaySeed % (firstMax - firstMin + 1)),
    cooldownMs: coolMin + (cooldownSeed % (coolMax - coolMin + 1)),
  };
}

interface Choice {
  kind: 'attack' | 'cast' | 'ultimate';
  rotation: Rotation;
}

/** The slot a Specter is on, in the rotation its level allows. */
const slotOf = (rotation: Rotation, abilities: AbilityResolution): { kind: AbilitySlotId; index: number; length: number } => {
  const steps = rotationOf(abilities);
  const index = rotation.step % steps.length;
  return { kind: steps[index] ?? 'attack', index, length: steps.length };
};

/**
 * What a Specter plays at its next start. A slot its Bot may not play (locked, unknown level, or no animation yet) is skipped
 * and never queued. An Ultimate step that cannot play yet becomes an attack (cooldown, cap) or, only when casting is allowed, a
 * cast (sheets not ready) and keeps its step; at most one Ultimate step is ever pending per Specter.
 */
function chooseKind(rotation: Rotation, pair: Pair, input: PlannerInput, active: readonly Exchange[], nowMs: number): Choice {
  const { abilities, heroId } = pair;
  const steps = rotationOf(abilities);
  const stepAfter = (from: number): Rotation => ({ ...rotation, step: (from + 1) % steps.length });
  const castOr = (cast: boolean): 'attack' | 'cast' => (cast ? 'cast' : 'attack');
  let at = slotOf(rotation, abilities).index;
  for (let tried = 0; tried < steps.length; tried += 1) {
    const step = steps[at] ?? 'attack';
    if (step === 'attack') return { kind: 'attack', rotation: stepAfter(at) };
    if (step === 'cast') {
      if (canPlay(abilities, 'cast')) return { kind: 'cast', rotation: stepAfter(at) };
    } else if (step === 'ultimate' && canPlay(abilities, 'ultimate')) {
      const keep = { ...rotation, step: at };
      if (nowMs < rotation.ultimateReadyAtMs || ultimatesPlaying(active, nowMs) >= MAX_CONCURRENT_ULTIMATES) return { kind: 'attack', rotation: keep };
      if (input.ultimate?.failed.has(heroId) === true || ultimateTimingOf(heroId) === null) return { kind: castOr(canPlay(abilities, 'cast')), rotation: stepAfter(at) };
      if (input.ultimate?.ready.has(heroId) !== true) return { kind: castOr(canPlay(abilities, 'cast')), rotation: keep };
      return { kind: 'ultimate', rotation: { ...stepAfter(at), ultimateReadyAtMs: nowMs + rotation.cooldownMs } };
    }
    at = (at + 1) % steps.length;
  }
  return { kind: 'attack', rotation: stepAfter(at) };
}

/**
 * The heroes whose sheets should be loading now: Specters whose next exchange is an Ultimate that is ready and due soon, the
 * soonest first and no more than two. A Specter that cannot play an Ultimate yet asks for nothing.
 */
export function ultimateWarmList(state: PlannerState, input: PlannerInput, nowMs: number): string[] {
  const wanted: Array<{ heroId: string; atMs: number }> = [];
  for (const pair of eligiblePairs(input, nowMs)) {
    const rotation = state.rotation.get(pair.bindingId);
    const slot = state.due.get(pair.key);
    if (rotation === undefined || slot === undefined || !canPlay(pair.abilities, 'ultimate') || slotOf(rotation, pair.abilities).kind !== 'ultimate') continue;
    if (Math.max(slot.atMs, rotation.ultimateReadyAtMs) - nowMs > ULTIMATE_WARM_LEAD_MS) continue;
    if (!wanted.some((entry) => entry.heroId === pair.heroId)) wanted.push({ heroId: pair.heroId, atMs: Math.max(slot.atMs, rotation.ultimateReadyAtMs) });
  }
  return wanted.sort((a, b) => a.atMs - b.atMs || (a.heroId < b.heroId ? -1 : 1)).slice(0, ULTIMATE_WARM_LIMIT).map((entry) => entry.heroId);
}

/** What a Bot may play in place of a request its level or XP reading does not allow: an Ultimate becomes a cast only when casting is allowed, anything else becomes an attack. */
function downgraded(abilities: AbilityResolution, kind: Exclude<ExchangeKind, 'exalted'>): Exclude<ExchangeKind, 'exalted'> {
  if (kind === 'recoil' || canPlay(abilities, kind)) return kind;
  return kind === 'ultimate' && canPlay(abilities, 'cast') ? 'cast' : 'attack';
}

/** One exchange's whole timeline from its start: the arena planner and the Specters showcase practice target both build it here. */
export function build(id: number, kind: ExchangeKind, pair: Pair | null, workId: string, minionType: MinionType, nowMs: number, strong: boolean): Exchange {
  // No Exalted animation exists yet: an Exalted request builds the hero-less shape a missing hero does, and the planner never starts one.
  const asked = kind === 'exalted' ? 'recoil' : pair === null ? kind : downgraded(pair.abilities, kind);
  const timing = pair === null || asked === 'recoil' ? null : combatTimingOf(pair.heroId);
  const phases = asked === 'ultimate' && pair !== null && timing !== null ? ultimateTimingOf(pair.heroId) : null;
  const played = asked === 'ultimate' && phases === null ? (pair !== null && canPlay(pair.abilities, 'cast') ? 'cast' : 'attack') : asked;
  const length = timing === null ? 0 : phases !== null ? phases.charge + phases.launch + ULTIMATE_GESTURE_TAIL_MS : played === 'cast' ? timing.cast : timing.attack;
  const impact = timing === null ? RECOIL_ONLY_IMPACT_MS : phases !== null ? ultimateImpactMs(phases) : played === 'cast' ? timing.castImpact : timing.attackImpact;
  const fxEnd = phases !== null ? nowMs + ultimateTotalMs(phases) : nowMs + length;
  const hitEnd = nowMs + impact + MINION_DURATIONS_MS[minionType].hit;
  const counterStart = hitEnd + COUNTER_GAP_MS;
  const counterImpact = counterStart + MINION_COUNTER[minionType].impact;
  const counterEnd = counterStart + MINION_COUNTER[minionType].attack;
  const flinchEnd = counterImpact + FLINCH_MS;
  const counters = timing !== null;
  return {
    id,
    kind: timing === null ? 'recoil' : played,
    bindingId: timing === null ? null : (pair?.bindingId ?? null),
    heroId: timing === null ? null : (pair?.heroId ?? null),
    workId,
    minionType,
    startMs: nowMs,
    impactMs: nowMs + impact,
    heroEndMs: nowMs + length,
    hitEndMs: hitEnd,
    counterStartMs: counters ? counterStart : hitEnd,
    counterImpactMs: counters ? counterImpact : hitEnd,
    counterEndMs: counters ? counterEnd : hitEnd,
    flinchEndMs: counters ? flinchEnd : hitEnd,
    endMs: counters ? Math.max(counterEnd, flinchEnd, fxEnd) : hitEnd,
    strong: strong || phases !== null,
    power: phases !== null ? 'ultimate' : strong ? 'cast' : 'attack',
    fxEndMs: fxEnd,
  };
}

/** Drops what no longer holds: pairs that vanished, finished exchanges, and exchanges whose hero or enemy left the field. */
function reconcile(state: PlannerState, input: PlannerInput, nowMs: number): PlannerState {
  const keys = new Set(input.pairs.map((pair) => pair.key));
  const heroes = new Set(input.pairs.map((pair) => pair.bindingId));
  const kept = state.active.filter(
    (exchange) =>
      exchange.endMs > nowMs &&
      input.liveWorkIds.has(exchange.workId) &&
      (exchange.bindingId === null || (heroes.has(exchange.bindingId) && heldUntil(input, exchange.bindingId) <= nowMs)) &&
      (exchange.kind === 'recoil' || keys.has(`${exchange.bindingId}:${exchange.workId}`)),
  );
  const free = new Map(state.enemyFreeAtMs);
  for (const exchange of state.active) if (!kept.includes(exchange)) free.set(exchange.workId, Math.max(free.get(exchange.workId) ?? 0, Math.min(exchange.endMs, nowMs) + TURN_GAP_MS));
  const due = new Map<string, Due>();
  for (const pair of input.pairs) {
    const existing = state.due.get(pair.key);
    if (existing !== undefined) due.set(pair.key, existing);
    else {
      // A new pair gets its first slot from "now": no catch-up burst after a resume.
      const seed = nextSeed(seedOf(pair.key));
      due.set(pair.key, { atMs: nowMs + delayOf(seed), seed });
    }
  }
  const rotation = new Map<string, Rotation>();
  for (const bindingId of heroes) rotation.set(bindingId, state.rotation.get(bindingId) ?? newRotation(bindingId, nowMs));
  return { nextId: state.nextId, due, active: kept, enemyFreeAtMs: free, rotation };
}

export interface Advance {
  state: PlannerState;
  /** When to wake next, or null when nothing is scheduled. */
  nextWakeMs: number | null;
}

/** Starts every exchange that is due, applying turn-taking and the cap, then reports the next time something changes. */
export function advance(previous: PlannerState, input: PlannerInput, nowMs: number): Advance {
  let state = reconcile(previous, input, nowMs);
  const due = new Map(state.due);
  const free = new Map(state.enemyFreeAtMs);
  let active = [...state.active];
  let nextId = state.nextId;
  const rotation = new Map(state.rotation);
  const eligible = eligiblePairs(input, nowMs);
  const pairByKey = new Map(eligible.map((pair) => [pair.key, pair]));
  for (const pair of input.pairs) {
    const holdEnd = heldUntil(input, pair.bindingId);
    const slot = due.get(pair.key);
    if (slot !== undefined && holdEnd > nowMs && slot.atMs < holdEnd) {
      const seed = nextSeed(slot.seed);
      due.set(pair.key, { atMs: holdEnd + delayOf(seed), seed });
    }
  }
  const ready = [...due.entries()].filter(([key, slot]) => slot.atMs <= nowMs && pairByKey.has(key)).sort((a, b) => a[1].atMs - b[1].atMs || (a[0] < b[0] ? -1 : 1));
  for (const [key, slot] of ready) {
    const pair = pairByKey.get(key);
    if (pair === undefined) continue;
    const enemyBusyUntil = Math.max(free.get(pair.workId) ?? 0, ...active.filter((exchange) => exchange.workId === pair.workId).map((exchange) => exchange.endMs + TURN_GAP_MS));
    const heroBusyUntil = Math.max(0, ...active.filter((exchange) => exchange.bindingId === pair.bindingId).map((exchange) => exchange.flinchEndMs));
    if (enemyBusyUntil > nowMs || heroBusyUntil > nowMs) {
      due.set(key, { atMs: Math.max(enemyBusyUntil, heroBusyUntil, nowMs + 1), seed: slot.seed });
      continue;
    }
    if (layerCount(active) >= MAX_CONCURRENT_EXCHANGES) {
      const seed = nextSeed(slot.seed);
      due.set(key, { atMs: nowMs + delayOf(seed), seed });
      continue;
    }
    const current = rotation.get(pair.bindingId) ?? newRotation(pair.bindingId, nowMs);
    const choice = chooseKind(current, pair, input, active, nowMs);
    rotation.set(pair.bindingId, choice.rotation);
    const exchange = build(nextId, choice.kind, pair, pair.workId, pair.minionType, nowMs, false);
    nextId += 1;
    active = [...active, exchange];
    const seed = nextSeed(slot.seed);
    due.set(key, { atMs: exchange.heroEndMs + delayOf(seed), seed });
  }
  state = { nextId, due, active, enemyFreeAtMs: free, rotation };
  return { state, nextWakeMs: nextWake(state, input, nowMs) };
}

function nextWake(state: PlannerState, input: PlannerInput, nowMs: number): number | null {
  const times: number[] = [];
  for (const slot of state.due.values()) times.push(slot.atMs);
  for (const holdEnd of input.holdUntil?.values() ?? []) times.push(holdEnd);
  for (const exchange of state.active) times.push(exchange.heroEndMs, exchange.impactMs, exchange.hitEndMs, exchange.counterStartMs, exchange.counterImpactMs, exchange.counterEndMs, exchange.flinchEndMs, exchange.fxEndMs, exchange.endMs);
  const upcoming = times.filter((time) => time > nowMs);
  return upcoming.length === 0 ? null : Math.min(...upcoming);
}

/**
 * A milestone count rose for `workId` between two visible polls: one strong recoil, cast by the first working hero in
 * sorted order that is engaged on it. With no hero, or with every layer slot in use, the recoil plays alone.
 */
export function requestCast(previous: PlannerState, input: PlannerInput, workId: string, nowMs: number): PlannerState {
  const state = reconcile(previous, input, nowMs);
  if (!input.liveWorkIds.has(workId)) return state;
  if (state.active.some((exchange) => exchange.kind === 'ultimate' && exchange.workId === workId && nowMs < exchange.hitEndMs)) return state;
  const candidates = eligiblePairs(input, nowMs)
    .filter((pair) => pair.workId === workId && canPlay(pair.abilities, 'cast')).sort((a, b) => (a.bindingId < b.bindingId ? -1 : a.bindingId > b.bindingId ? 1 : 0));
  const withoutThisEnemy = state.active.filter((exchange) => exchange.workId !== workId);
  const hero = candidates.find((pair) => !withoutThisEnemy.some((exchange) => exchange.bindingId === pair.bindingId && exchange.flinchEndMs > nowMs));
  const kind: ExchangeKind = hero !== undefined && layerCount(withoutThisEnemy) < MAX_CONCURRENT_EXCHANGES ? 'cast' : 'recoil';
  const minionType = eligiblePairs(input, nowMs).find((pair) => pair.workId === workId)?.minionType ?? 'patchling';
  const exchange = build(state.nextId, kind, kind === 'cast' ? (hero ?? null) : null, workId, minionType, nowMs, true);
  const due = new Map(state.due);
  if (kind === 'cast' && hero !== undefined) due.set(hero.key, { atMs: exchange.heroEndMs + delayOf(nextSeed(state.due.get(hero.key)?.seed ?? seedOf(hero.key))), seed: nextSeed(state.due.get(hero.key)?.seed ?? seedOf(hero.key)) });
  return { nextId: state.nextId + 1, due, active: [...withoutThisEnemy, exchange], enemyFreeAtMs: state.enemyFreeAtMs, rotation: state.rotation };
}

/** What the scene draws at one instant. A hero animates until `heroEndMs`; an enemy recoils from `impactMs` to `hitEndMs`, strikes back from `counterStartMs` to `counterEndMs`, and the hero flinches until `flinchEndMs`. */
export interface HeroView {
  exchangeId: number;
  kind: 'attack' | 'cast' | 'ultimate';
  workId: string;
}
export interface EnemyView {
  exchangeId: number;
  strong: boolean;
  power: Power;
  /** When the hit began on the planner clock. A scene that commits the hit late starts its animation this far in. */
  impactMs: number;
  /** The hero the recoil is away from, or null for a recoil with no hero. */
  bindingId: string | null;
}
/** A minion striking back at its hero. */
export interface CounterView {
  exchangeId: number;
  bindingId: string;
}
/** A hero flinching from its minion's strike. */
export interface FlinchView {
  exchangeId: number;
  workId: string;
}
/** An Ultimate whose effect layer is playing; `elapsedMs` is how far into it the snapshot was taken. */
export interface UltimateView {
  exchangeId: number;
  workId: string;
  startMs: number;
  elapsedMs: number;
}
export interface ExchangeSnapshot {
  heroes: ReadonlyMap<string, HeroView>;
  /** Ultimates whose effect layer is playing right now, by the binding id of the hero that cast them. */
  ultimates: ReadonlyMap<string, UltimateView>;
  enemies: ReadonlyMap<string, EnemyView>;
  /** Minions that are striking back right now, by work id. */
  counters: ReadonlyMap<string, CounterView>;
  /** Heroes that are flinching right now, by binding id. */
  flinches: ReadonlyMap<string, FlinchView>;
  /** Exchanges drawing a hero layer right now. */
  layers: number;
}

export const EMPTY_SNAPSHOT: ExchangeSnapshot = { heroes: new Map(), ultimates: new Map(), enemies: new Map(), counters: new Map(), flinches: new Map(), layers: 0 };

export function snapshotOf(state: PlannerState, nowMs: number): ExchangeSnapshot {
  const heroes = new Map<string, HeroView>();
  const ultimates = new Map<string, UltimateView>();
  const enemies = new Map<string, EnemyView>();
  const counters = new Map<string, CounterView>();
  const flinches = new Map<string, FlinchView>();
  let layers = 0;
  for (const exchange of state.active) {
    if (exchange.kind !== 'recoil' && exchange.bindingId !== null && nowMs >= exchange.startMs && nowMs < exchange.heroEndMs) {
      heroes.set(exchange.bindingId, { exchangeId: exchange.id, kind: exchange.kind, workId: exchange.workId });
      layers += 1;
    }
    if (exchange.kind === 'ultimate' && exchange.bindingId !== null && nowMs >= exchange.startMs && nowMs < exchange.fxEndMs) {
      ultimates.set(exchange.bindingId, { exchangeId: exchange.id, workId: exchange.workId, startMs: exchange.startMs, elapsedMs: nowMs - exchange.startMs });
    }
    if (nowMs >= exchange.impactMs && nowMs < exchange.hitEndMs) enemies.set(exchange.workId, { exchangeId: exchange.id, strong: exchange.strong, power: exchange.power, impactMs: exchange.impactMs, bindingId: exchange.bindingId });
    if (exchange.kind !== 'recoil' && exchange.bindingId !== null) {
      if (nowMs >= exchange.counterStartMs && nowMs < exchange.counterEndMs) counters.set(exchange.workId, { exchangeId: exchange.id, bindingId: exchange.bindingId });
      if (nowMs >= exchange.counterImpactMs && nowMs < exchange.flinchEndMs) flinches.set(exchange.bindingId, { exchangeId: exchange.id, workId: exchange.workId });
    }
  }
  return { heroes, ultimates, enemies, counters, flinches, layers };
}

/** A stable text form, so the hook can skip a render when nothing the scene draws has changed. */
export const signatureOf = (snapshot: ExchangeSnapshot): string =>
  [...snapshot.heroes].map(([id, view]) => `h${id}=${view.exchangeId}`).join(',') +
  '|' +
  [...snapshot.enemies].map(([id, view]) => `e${id}=${view.exchangeId}`).join(',') +
  '|' +
  [...snapshot.counters].map(([id, view]) => `c${id}=${view.exchangeId}`).join(',') +
  '|' +
  [...snapshot.flinches].map(([id, view]) => `f${id}=${view.exchangeId}`).join(',') +
  '|' +
  [...snapshot.ultimates].map(([id, view]) => `u${id}=${view.exchangeId}`).join(',');

/** The signature of a snapshot with nothing in it. */
export const EMPTY_SIGNATURE: string = signatureOf(EMPTY_SNAPSHOT);
