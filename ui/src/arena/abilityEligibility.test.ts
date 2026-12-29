import { describe, expect, it } from 'vitest';
import { ULTIMATE_HERO_IDS } from './ultimateTiming';
import { EXALTED_COOLDOWN_MS, IMPLEMENTED_ABILITIES, implementedFor, MAX_CONCURRENT_EXALTED, ROTATION_L1, ROTATION_L10, ROTATION_L2, ROTATION_L5, canPlay, resolveAbilities, rotationOf, stateOf } from './abilityEligibility';
import type { EligibilityInput } from './abilityEligibility';

const at = (level: number, over: Partial<EligibilityInput> = {}) => resolveAbilities({ bindingId: 'bot', level, xpReading: 'ready', mode: 'live', ...over });
const states = (resolution: ReturnType<typeof at>) => resolution.statuses.map((status) => `${status.id}:${status.state}`);

describe('resolveAbilities', () => {
  it.each([
    [1, ['attack:available', 'cast:locked', 'ultimate:locked', 'exalted:locked']],
    [2, ['attack:available', 'cast:available', 'ultimate:locked', 'exalted:locked']],
    [4, ['attack:available', 'cast:available', 'ultimate:locked', 'exalted:locked']],
    [5, ['attack:available', 'cast:available', 'ultimate:available', 'exalted:locked']],
    [9, ['attack:available', 'cast:available', 'ultimate:available', 'exalted:locked']],
    [10, ['attack:available', 'cast:available', 'ultimate:available', 'exalted:not-implemented']],
  ])('level %i', (level, expected) => {
    expect(states(at(level))).toEqual(expected);
  });

  it.each([
    [1, ['attack:available', 'cast:locked', 'ultimate:locked', 'exalted:locked']],
    [4, ['attack:available', 'cast:available', 'ultimate:locked', 'exalted:locked']],
    [5, ['attack:available', 'cast:available', 'ultimate:not-implemented', 'exalted:locked']],
    [10, ['attack:available', 'cast:available', 'ultimate:not-implemented', 'exalted:not-implemented']],
  ])('vi has no Ultimate to play at level %i', (level, expected) => {
    expect(states(at(level, { heroId: 'vi' }))).toEqual(expected);
    expect(canPlay(at(level, { heroId: 'vi' }), 'ultimate')).toBe(false);
  });

  it('keeps Vi out of the Ultimate hero ids', () => {
    expect(ULTIMATE_HERO_IDS).toHaveLength(11);
    expect(ULTIMATE_HERO_IDS).not.toContain('vi');
  });

  it('keeps the level 5 Ultimate at level 10 (additive)', () => {
    expect(canPlay(at(10), 'ultimate')).toBe(true);
  });

  it.each(['loading', 'failed'] as const)('allows Attack only while XP is %s, with advanced slots unavailable and never locked at Level 1', (xpReading) => {
    const resolution = at(1, { xpReading });
    expect(states(resolution)).toEqual(['attack:available', 'cast:unavailable', 'ultimate:unavailable', 'exalted:unavailable']);
    expect(rotationOf(resolution)).toBe(ROTATION_L1);
  });

  it('ignores a high placeholder level while XP is not read', () => {
    expect(canPlay(at(10, { xpReading: 'failed' }), 'ultimate')).toBe(false);
  });

  it('refuses a level that is not an integer', () => {
    expect(canPlay(at(Number.NaN), 'cast')).toBe(false);
    expect(canPlay(at(2.5), 'cast')).toBe(false);
  });

  it('allows Attack only in a recap, whatever level it is handed', () => {
    const resolution = at(10, { mode: 'recap' });
    expect(states(resolution)).toEqual(['attack:available', 'cast:unavailable', 'ultimate:unavailable', 'exalted:unavailable']);
  });

  it('shows every implemented ability in practice without reading a level', () => {
    const resolution = at(1, { mode: 'practice', xpReading: 'loading' });
    expect(states(resolution)).toEqual(['attack:available', 'cast:available', 'ultimate:available', 'exalted:not-implemented']);
  });

  it('plays an Exalted slot when an animation exists for it', () => {
    expect(canPlay(at(10, { implemented: { ...IMPLEMENTED_ABILITIES, exalted: true } }), 'exalted')).toBe(true);
  });

  it('resolves two Bots at different levels independently, keyed by bindingId', () => {
    const low = at(1, { bindingId: 'low' });
    const high = at(6, { bindingId: 'high' });
    expect([low.bindingId, high.bindingId]).toEqual(['low', 'high']);
    expect(canPlay(low, 'ultimate')).toBe(false);
    expect(canPlay(high, 'ultimate')).toBe(true);
  });

  it('reports an unknown slot as unavailable', () => {
    expect(stateOf({ bindingId: 'x', statuses: [] }, 'cast')).toBe('unavailable');
  });
});

describe('rotationOf', () => {
  it.each([
    [1, ROTATION_L1],
    [2, ROTATION_L2],
    [4, ROTATION_L2],
    [5, ROTATION_L5],
    [9, ROTATION_L5],
    [10, ROTATION_L10],
    [25, ROTATION_L10],
  ])('level %i uses its rotation', (level, rotation) => {
    expect(rotationOf(at(level))).toBe(rotation);
  });

  it('matches the proposed rotations', () => {
    expect([...ROTATION_L2]).toEqual(['attack', 'attack', 'cast']);
    expect([...ROTATION_L5]).toEqual(['attack', 'attack', 'cast', 'attack', 'attack', 'ultimate']);
    expect([...ROTATION_L10]).toEqual(['attack', 'attack', 'cast', 'attack', 'ultimate', 'attack', 'cast', 'attack', 'exalted']);
  });

  it('uses the Attack rotation for a recap and for unknown XP', () => {
    expect(rotationOf(at(10, { mode: 'recap' }))).toBe(ROTATION_L1);
    expect(rotationOf(at(10, { xpReading: 'loading' }))).toBe(ROTATION_L1);
  });
});

describe('Exalted limits', () => {
  it('records the proposed 35 to 50 second cooldown and a cap of one', () => {
    expect([...EXALTED_COOLDOWN_MS]).toEqual([35_000, 50_000]);
    expect(MAX_CONCURRENT_EXALTED).toBe(1);
  });
});

describe('per-hero readiness', () => {
  it('gives each known hero the global default, value for value', () => {
    for (const heroId of ULTIMATE_HERO_IDS) expect(implementedFor(heroId)).toEqual(IMPLEMENTED_ABILITIES);
  });

  it('gives an unknown hero no Ultimate, and no hero the default', () => {
    expect(implementedFor('newcomer')).toEqual({ ...IMPLEMENTED_ABILITIES, ultimate: false });
    expect(implementedFor(null)).toEqual(IMPLEMENTED_ABILITIES);
    expect(implementedFor(undefined)).toEqual(IMPLEMENTED_ABILITIES);
    expect(implementedFor('toString')).toEqual({ ...IMPLEMENTED_ABILITIES, ultimate: false });
  });

  it('keeps level precedence for a hero with no Ultimate', () => {
    expect(stateOf(at(4, { heroId: 'newcomer' }), 'ultimate')).toBe('locked');
    expect(stateOf(at(5, { heroId: 'newcomer' }), 'ultimate')).toBe('not-implemented');
    expect(stateOf(at(1, { heroId: 'newcomer', mode: 'practice' }), 'ultimate')).toBe('not-implemented');
    expect(stateOf(at(5, { heroId: 'newcomer', mode: 'recap' }), 'ultimate')).toBe('unavailable');
    expect(stateOf(at(5, { heroId: 'newcomer', xpReading: 'loading' }), 'ultimate')).toBe('unavailable');
  });

  it('lets an explicit implemented map win', () => {
    expect(stateOf(at(5, { heroId: 'newcomer', implemented: IMPLEMENTED_ABILITIES }), 'ultimate')).toBe('available');
    expect(stateOf(at(5, { heroId: 'vell', implemented: { ...IMPLEMENTED_ABILITIES, ultimate: false } }), 'ultimate')).toBe('not-implemented');
  });

  it('keeps the Ultimate step in the rotation for a hero with no Ultimate', () => {
    expect(rotationOf(at(5, { heroId: 'newcomer' }))).toEqual(ROTATION_L5);
  });

  it('changes nothing for any of the eleven at levels 1, 2, 5 and 10 in every mode', () => {
    for (const heroId of ULTIMATE_HERO_IDS) {
      for (const level of [1, 2, 5, 10]) {
        for (const mode of ['live', 'recap', 'practice'] as const) {
          for (const xpReading of ['ready', 'loading'] as const) {
            expect(at(level, { heroId, mode, xpReading }).statuses, `${heroId} ${level} ${mode} ${xpReading}`).toEqual(at(level, { mode, xpReading }).statuses);
          }
        }
      }
    }
  });
});
