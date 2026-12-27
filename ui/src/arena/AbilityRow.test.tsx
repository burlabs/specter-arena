import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ABILITY_SLOTS } from '../specters/abilitySlots';
import { AbilityRow } from './AbilityRow';
import type { XpReading } from './sceneModel';

const row = (level: number, xpReading: XpReading = 'ready', mode: 'live' | 'recap' = 'live', heroId?: string) => {
  render(<AbilityRow bindingId="bot" level={level} xpReading={xpReading} mode={mode} heroId={heroId} />);
  return within(screen.getByRole('list', { name: 'Abilities' })).getAllByRole('listitem');
};
const texts = (items: HTMLElement[]) => items.map((item) => item.textContent);
const disabled = (items: HTMLElement[]) => items.map((item) => item.querySelector('button')?.disabled ?? false);

describe('AbilityRow', () => {
  it('names the four slots in order, with the level each unlocks at', () => {
    expect(ABILITY_SLOTS.map((slot) => slot.unlockLevel)).toEqual([1, 2, 5, 10]);
    expect(row(1).map((item) => item.getAttribute('data-ability'))).toEqual(['attack', 'cast', 'ultimate', 'exalted']);
  });

  it('disables the locked buttons at level 1 and says where each unlocks', () => {
    const items = row(1);
    expect(texts(items)).toEqual(['AttackUnlocked', 'CastUnlocks at Lv. 2', 'UltimateUnlocks at Lv. 5', 'Exalted UltimateUnlocks at Lv. 10']);
    expect(disabled(items)).toEqual([false, true, true, true]);
  });

  it('unlocks Cast at level 2 and Ultimate at level 5', () => {
    expect(texts(row(2))).toEqual(['AttackUnlocked', 'CastUnlocked', 'UltimateUnlocks at Lv. 5', 'Exalted UltimateUnlocks at Lv. 10']);
  });

  it('keeps Exalted disabled with a not-available note at level 10, and the Ultimate unlocked', () => {
    const items = row(10);
    expect(texts(items)).toEqual(['AttackUnlocked', 'CastUnlocked', 'UltimateUnlocked', 'Exalted UltimateNot available yet']);
    expect(disabled(items)).toEqual([false, false, false, true]);
  });

  it.each<XpReading>(['loading', 'failed'])('shows the advanced slots unavailable, not locked at Level 1, while XP is %s', (xpReading) => {
    const items = row(1, xpReading);
    expect(texts(items)).toEqual(['AttackUnlocked', 'CastUnavailable until the level is read', 'UltimateUnavailable until the level is read', 'Exalted UltimateUnavailable until the level is read']);
    expect(items.map((item) => item.textContent).join(' ')).not.toMatch(/Unlocks at/);
  });

  it('shows a recap as Attack only', () => {
    expect(texts(row(10, 'loading', 'recap'))).toEqual(['AttackUnlocked', 'CastNot used in recorded combat', 'UltimateNot used in recorded combat', 'Exalted UltimateNot used in recorded combat']);
  });

  it('shows a neutral not-available note for a hero with no Ultimate, and unchanged for a known hero', () => {
    const none = row(5, 'ready', 'live', 'newcomer');
    expect(texts(none)).toEqual(['AttackUnlocked', 'CastUnlocked', 'UltimateNot available yet', 'Exalted UltimateUnlocks at Lv. 10']);
    expect(disabled(none)).toEqual([false, false, true, true]);
  });

  it('keeps the Ultimate unlocked for a known hero and when no hero is given', () => {
    expect(texts(row(5, 'ready', 'live', 'vell'))[2]).toBe('UltimateUnlocked');
  });
});
