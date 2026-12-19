import { describe, expect, it, vi } from 'vitest';
import { HERO_IDS } from '../contracts/types';
import { EMPTY_SIGNATURE, EMPTY_SNAPSHOT, advance, build, initialPlanner, plannerInputOf, signatureOf, snapshotOf } from './exchangePlanner';
import type { Exchange, Pair, PlannerState } from './exchangePlanner';
import { resolveAbilities } from './abilityEligibility';
import { COUNTER_GAP_MS, FLINCH_MS, HERO_COMBAT, MINION_COUNTER } from './heroCombat';
import { MINION_DURATIONS_MS } from './AnimatedMinion';
import { ULTIMATE_GESTURE_TAIL_MS, ULTIMATE_TIMING, ultimateImpactMs, ultimateTotalMs } from './ultimateTiming';

vi.mock('./ultimateTiming', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./ultimateTiming')>();
  return { ...actual, ultimateTimingOf: (heroId: string) => (heroId === 'ember' ? null : actual.ultimateTimingOf(heroId)) };
});

const pairOf = (heroId: string, minionType: 'patchling' | 'patchbrute' = 'patchling'): Pair => ({ key: 'b:w1', bindingId: 'b', heroId, workId: 'w1', minionType, abilities: resolveAbilities({ bindingId: 'b', level: 5, xpReading: 'ready', mode: 'live' }) });
const withActive = (...active: Exchange[]): PlannerState => ({ ...initialPlanner(), active });

describe('build for an Ultimate', () => {
  it.each(HERO_IDS.filter((id) => id !== 'ember'))('lays %s out from its phase table, with the minion hit at the impact time', (heroId) => {
    const timing = ULTIMATE_TIMING[heroId];
    const x = build(1, 'ultimate', pairOf(heroId), 'w1', 'patchling', 10_000, false);
    expect(x.kind).toBe('ultimate');
    expect(x.power).toBe('ultimate');
    expect(x.strong).toBe(true);
    expect(x.impactMs).toBe(10_000 + timing.charge + timing.launch + timing.flight);
    expect(x.impactMs).toBe(10_000 + ultimateImpactMs(timing));
    expect(x.heroEndMs).toBe(10_000 + timing.charge + timing.launch + ULTIMATE_GESTURE_TAIL_MS);
    expect(x.fxEndMs).toBe(10_000 + ultimateTotalMs(timing));
    expect(x.hitEndMs).toBe(x.impactMs + MINION_DURATIONS_MS.patchling.hit);
  });

  it('derives the counter and the flinch from the end of the hit exactly as for an attack, and ends after the last of them', () => {
    const x = build(1, 'ultimate', pairOf('vell'), 'w1', 'patchling', 0, false);
    expect(x.impactMs).toBe(950);
    expect(x.heroEndMs).toBe(610);
    expect(x.fxEndMs).toBe(1_600);
    expect(x.hitEndMs).toBe(1_270);
    expect(x.counterStartMs).toBe(x.hitEndMs + COUNTER_GAP_MS);
    expect(x.counterImpactMs).toBe(x.counterStartMs + MINION_COUNTER.patchling.impact);
    expect(x.flinchEndMs).toBe(x.counterImpactMs + FLINCH_MS);
    expect(x.endMs).toBe(2_010);
    for (const heroId of HERO_IDS.filter((id) => id !== 'ember')) {
      const built = build(1, 'ultimate', pairOf(heroId, 'patchbrute'), 'w1', 'patchbrute', 0, false);
      expect(built.endMs).toBeGreaterThanOrEqual(built.fxEndMs);
      expect(built.endMs).toBe(Math.max(built.counterEndMs, built.flinchEndMs, built.fxEndMs));
    }
  });

  it('falls back to a cast for a hero with combat timing but no Ultimate row', () => {
    const x = build(1, 'ultimate', pairOf('ember'), 'w1', 'patchling', 0, false);
    expect(x.kind).toBe('cast');
    expect(x.power).toBe('attack');
    expect(x.impactMs).toBe(HERO_COMBAT.ember.castImpact);
    expect(x.heroEndMs).toBe(HERO_COMBAT.ember.cast);
    expect(x.fxEndMs).toBe(x.heroEndMs);
  });

  it('keeps attack, cast and recoil timings and gives them their own power', () => {
    const attack = build(1, 'attack', pairOf('vell'), 'w1', 'patchling', 0, false);
    expect([attack.power, attack.fxEndMs, attack.impactMs]).toEqual(['attack', HERO_COMBAT.vell.attack, HERO_COMBAT.vell.attackImpact]);
    const cast = build(2, 'cast', pairOf('vell'), 'w1', 'patchling', 0, true);
    expect([cast.power, cast.fxEndMs, cast.impactMs]).toEqual(['cast', HERO_COMBAT.vell.cast, HERO_COMBAT.vell.castImpact]);
    const recoil = build(3, 'recoil', null, 'w1', 'patchling', 0, true);
    expect([recoil.kind, recoil.power, recoil.fxEndMs, recoil.heroEndMs]).toEqual(['recoil', 'cast', 0, 0]);
  });
});

describe('snapshotOf for an Ultimate', () => {
  const x = build(4, 'ultimate', pairOf('vell'), 'w1', 'patchling', 1_000, false);
  const state = withActive(x);

  it('lists the Ultimate while its layer plays, with how far into it the snapshot is', () => {
    expect(snapshotOf(state, 999).ultimates.size).toBe(0);
    expect(snapshotOf(state, 1_000).ultimates.get('b')).toEqual({ exchangeId: 4, workId: 'w1', startMs: 1_000, elapsedMs: 0 });
    expect(snapshotOf(state, 1_730).ultimates.get('b')?.elapsedMs).toBe(730);
    expect(snapshotOf(state, 2_599).ultimates.has('b')).toBe(true);
    expect(snapshotOf(state, 2_600).ultimates.size).toBe(0);
  });

  it('shows the hero gesture until the hero end, and the strong minion hit from the impact', () => {
    expect(snapshotOf(state, 1_000).heroes.get('b')).toEqual({ exchangeId: 4, kind: 'ultimate', workId: 'w1' });
    expect(snapshotOf(state, 1_609).heroes.get('b')?.kind).toBe('ultimate');
    expect(snapshotOf(state, 1_610).heroes.size).toBe(0);
    expect(snapshotOf(state, 1_949).enemies.size).toBe(0);
    expect(snapshotOf(state, 1_950).enemies.get('w1')).toMatchObject({ exchangeId: 4, strong: true, power: 'ultimate', impactMs: 1_950, bindingId: 'b' });
    expect(snapshotOf(state, 2_270).enemies.size).toBe(0);
  });

  it('draws no Ultimate for a recoil, an attack or a cast', () => {
    const others = withActive(build(1, 'attack', pairOf('vell'), 'w1', 'patchling', 0, false), build(2, 'cast', pairOf('stitch'), 'w2', 'patchling', 0, true), build(3, 'recoil', null, 'w3', 'patchling', 0, true));
    expect(snapshotOf(others, 100).ultimates.size).toBe(0);
  });

  it('changes the signature when an Ultimate starts, and keeps the empty signature for nothing', () => {
    expect(signatureOf(snapshotOf(state, 1_000))).not.toBe(signatureOf(EMPTY_SNAPSHOT));
    expect(signatureOf(snapshotOf(state, 1_000))).toContain('ub=4');
    expect(signatureOf(snapshotOf(state, 1_000))).not.toBe(signatureOf(snapshotOf(state, 1_700)));
    expect(signatureOf(EMPTY_SNAPSHOT)).toBe(EMPTY_SIGNATURE);
    expect(EMPTY_SIGNATURE).toBe('||||');
  });
});

describe('advance with an Ultimate on the field', () => {
  it('wakes at the end of the last phase, which is later than the hero gesture end', () => {
    const x = build(4, 'ultimate', pairOf('vell'), 'w1', 'patchling', 0, false);
    const input = plannerInputOf({ mode: 'FIXTURE', asOfMs: 1, specters: [], enemies: [], overflow: { enemies: 0, truncated: false }, coverage: { gaps: 0, unknownBots: 0 } });
    const wakes: number[] = [];
    let now = 0;
    const state = { ...withActive(x), due: new Map() };
    let result = advance(state, { ...input, pairs: [pairOf('vell')], liveWorkIds: new Set(['w1']) }, now);
    while (result.nextWakeMs !== null && wakes.length < 20) {
      wakes.push(result.nextWakeMs);
      now = result.nextWakeMs;
      result = advance(result.state, { ...input, pairs: [pairOf('vell')], liveWorkIds: new Set(['w1']) }, now);
      if (now > 2_100) break;
    }
    expect(wakes).toEqual(expect.arrayContaining([610, 950, 1_270, 1_390, 1_600, 1_650, 1_910, 2_010]));
  });
});
