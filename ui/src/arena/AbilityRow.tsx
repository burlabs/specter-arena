import { ABILITY_SLOTS } from '../specters/abilitySlots';
import { resolveAbilities } from './abilityEligibility';
import type { AbilityStatus, EligibilityMode } from './abilityEligibility';
import { INSPECTOR } from './copy';
import type { XpReading } from './sceneModel';

interface Props {
  level: number;
  xpReading: XpReading;
  bindingId: string;
  mode: Exclude<EligibilityMode, 'practice'>;
  heroId?: string | null;
}

function noteOf(status: AbilityStatus, mode: Props['mode']): string {
  if (status.state === 'available') return INSPECTOR.unlocked;
  if (status.state === 'locked') return INSPECTOR.unlocksAt(status.unlockLevel);
  if (status.state === 'not-implemented') return INSPECTOR.notAvailableYet;
  return mode === 'recap' ? INSPECTOR.recapAttackOnly : INSPECTOR.levelNotKnown;
}

/**
 * The four ability slots for one Bot, from the one resolver. A slot the Bot cannot play shows as a disabled button that says
 * why; an unknown level is never shown as Level 1.
 */
export function AbilityRow({ level, xpReading, bindingId, mode, heroId }: Props) {
  const { statuses } = resolveAbilities({ bindingId, level, xpReading, mode, heroId });
  return (
    <ul className="sa-arena-abilities" aria-label={INSPECTOR.abilities}>
      {ABILITY_SLOTS.map((slot) => {
        const status = statuses.find((entry) => entry.id === slot.id);
        if (status === undefined) return null;
        return (
          <li key={slot.id} className="sa-arena-ability" data-ability={slot.id} data-state={status.state}>
            {status.state === 'available' ? (
              <span className="sa-arena-ability__name">{slot.label}</span>
            ) : (
              <button type="button" className="sa-arena-ability__name sa-arena-ability__locked" disabled>
                {slot.label}
              </button>
            )}
            <span className="sa-arena-ability__level">{noteOf(status, mode)}</span>
          </li>
        );
      })}
    </ul>
  );
}
