import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ABILITY_SLOTS } from '../specters/abilitySlots';
import { AbilityRow } from './AbilityRow';

describe('AbilityRow', () => {
  it('names four slots with the level each is named for, in order', () => {
    render(<AbilityRow />);
    const items = within(screen.getByRole('list', { name: 'Abilities' })).getAllByRole('listitem');
    expect(items.map((item) => item.textContent)).toEqual(['AttackLv. 1', 'CastLv. 2', 'UltimateLv. 5', 'Exalted UltimateLv. 10Not available yet']);
    expect(ABILITY_SLOTS.map((slot) => slot.unlockLevel)).toEqual([1, 2, 5, 10]);
  });

  it('makes no claim about what is locked or unlocked, and has no control', () => {
    const { container } = render(<AbilityRow />);
    expect(container.textContent).not.toMatch(/\blocked|unlocked|unlocks|unlock at|available at/i);
    expect(container.querySelector('button, a, input, select')).toBeNull();
  });

  it('says only the Exalted slot is not available yet', () => {
    render(<AbilityRow />);
    expect(screen.getAllByText('Not available yet')).toHaveLength(1);
  });
});
