import { describe, expect, it } from 'vitest';
import { EXALTED_COOLDOWN_MS, IMPLEMENTED_ABILITIES, MAX_CONCURRENT_EXALTED, ROTATION_L1, ROTATION_L10, ROTATION_L2, ROTATION_L5, canPlay, resolveAbilities, rotationOf, stateOf } from './abilityEligibility';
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
