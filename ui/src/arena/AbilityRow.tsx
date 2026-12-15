import { ABILITY_SLOTS } from '../specters/abilitySlots';
import { ARENA, INSPECTOR } from './copy';

/** The four ability slots with the level each is named for. It makes no claim about what a Specter can cast today. */
export function AbilityRow() {
  return (
    <ul className="sa-arena-abilities" aria-label={INSPECTOR.abilities}>
      {ABILITY_SLOTS.map((slot) => (
        <li key={slot.id} className="sa-arena-ability" data-ability={slot.id}>
          <span className="sa-arena-ability__name">{slot.label}</span>
          <span className="sa-arena-ability__level">{ARENA.level(slot.unlockLevel)}</span>
          {slot.id === 'exalted' && <span className="sa-arena-ability__note">{INSPECTOR.exaltedNotAvailable}</span>}
        </li>
      ))}
    </ul>
  );
}
