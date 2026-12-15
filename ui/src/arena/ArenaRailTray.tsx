import type { RosterItemV1 } from '../contracts/types';
import { botCondition } from '../observatory/model';
import { SpecterPortrait } from '../specters/SpecterPortrait';
import { tokenInitials } from '../specters/model';
import { TRAY } from './copy';
import type { SceneModel } from './sceneModel';
import { isSelected } from './selection';
import type { ArenaSelection } from './selection';
import { asPortraitRecord } from './specterShape';
import type { ArenaSpecter } from './specterShape';

interface Props {
  model: SceneModel;
  bots: readonly RosterItemV1[];
  specters: ReadonlyMap<string, ArenaSpecter>;
  selection: ArenaSelection | null;
  onSelect: (selection: ArenaSelection) => void;
}

/** The folded rail: one portrait button per Specter on the field. Bots with no Specter stay in the full rail, where Assign is. */
export function ArenaRailTray({ model, bots, specters, selection, onSelect }: Props) {
  const botById = new Map(bots.map((bot) => [bot.bindingId, bot]));
  return (
    <ul className="sa-arena-tray" aria-label={TRAY.label}>
      {model.specters
        .filter((specter) => specter.heroId !== null)
        .map((specter) => {
          const record = specters.get(specter.bindingId);
          const bot = botById.get(specter.bindingId);
          return (
            <li key={specter.bindingId}>
              <button
                type="button"
                className="sa-arena-tray__button"
                aria-label={bot === undefined ? specter.displayName : TRAY.rowName(specter.displayName, botCondition(bot.condition).label)}
                aria-pressed={isSelected(selection, 'specter', specter.bindingId)}
                onClick={() => onSelect({ kind: 'specter', bindingId: specter.bindingId })}
              >
                {record !== undefined ? (
                  <SpecterPortrait specter={asPortraitRecord(record)} size="sm" decorative />
                ) : (
                  <span className="sa-token__placeholder" aria-hidden="true">
                    {tokenInitials(specter.displayName)}
                  </span>
                )}
              </button>
            </li>
          );
        })}
    </ul>
  );
}
