import { useId } from 'react';
import { INSPECTOR } from '../arena/copy';
import type { AbilityStatus } from '../arena/abilityEligibility';
import { Button } from '../observatory/ui';
import { ABILITY_SLOTS } from './abilitySlots';
import type { AbilitySlotId } from './abilitySlots';
import { SHOWCASE } from './copy';
import type { PracticeShowcase } from './usePracticeShowcase';

interface Props {
  showcase: PracticeShowcase;
  /**
   * `preview` is the unbound showcase: Attack, Cast and Ultimate, with Exalted as one line of text. `bot` is a Bot's own ability bar:
   * all four slots, each locked, unlocked or not yet implemented by that Bot's level.
   */
  mode: 'preview' | 'bot';
}

const PLAYABLE = ['attack', 'cast', 'ultimate'] as const;

const LABELS: Readonly<Record<AbilitySlotId, string>> = { attack: SHOWCASE.attack, cast: SHOWCASE.cast, ultimate: SHOWCASE.ultimate, exalted: 'Exalted Ultimate' };

function noteOf(status: AbilityStatus): string {
  if (status.state === 'available') return INSPECTOR.unlocked;
  if (status.state === 'locked') return INSPECTOR.unlocksAt(status.unlockLevel);
  if (status.state === 'not-implemented') return INSPECTOR.exaltedNotAvailable;
  return INSPECTOR.levelNotKnown;
}

/** Attack, Cast and Ultimate (and, in a Bot's bar, Exalted). A slot plays only when the resolution says it may; the rest are disabled and say why. */
export function PracticeControls({ showcase, mode }: Props) {
  const motionNoteId = useId();
  const ultimateNoteId = useId();
  const slotNoteId = useId();
  const { motion, practice, ultimateReady } = showcase;
  const slots = mode === 'bot' ? ABILITY_SLOTS.map((slot) => slot.id) : PLAYABLE;

  return (
    <>
      <ul className="sa-abilitybar" aria-label={SHOWCASE.abilities}>
        {slots.map((id) => {
          const status = showcase.abilities.statuses.find((entry) => entry.id === id);
          if (status === undefined) return null;
          const available = status.state === 'available';
          const playable = id !== 'exalted';
          const ultimateWaiting = id === 'ultimate' && !ultimateReady;
          const note = mode === 'bot' || !available ? noteOf(status) : null;
          const describedBy = !available ? `${slotNoteId}-${id}` : !motion ? motionNoteId : ultimateWaiting ? ultimateNoteId : undefined;
          return (
            <li key={id} className="sa-abilitybar__slot" data-ability={id} data-state={status.state}>
              <Button
                aria-disabled={playable ? practice.playing : undefined}
                disabled={!available || !playable || !motion || ultimateWaiting}
                aria-describedby={describedBy}
                onClick={playable ? () => practice.play(id) : undefined}
              >
                {LABELS[id]}
              </Button>
              {note !== null && (
                <span id={`${slotNoteId}-${id}`} className="sa-help sa-abilitybar__note">
                  {note}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {motion && !ultimateReady && showcase.abilities.statuses.some((status) => status.id === 'ultimate' && status.state === 'available') && (
        <p id={ultimateNoteId} className="sa-help" role="status">
          {showcase.heroFailed ? SHOWCASE.ultimateUnavailable : SHOWCASE.ultimateLoading}
        </p>
      )}
      {!motion && (
        <p id={motionNoteId} className="sa-help">
          {SHOWCASE.motionOff}
        </p>
      )}
    </>
  );
}
