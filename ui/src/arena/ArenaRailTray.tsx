import type { RosterItemV1 } from '../contracts/types';
import { botCondition } from '../observatory/model';
import { SpecterPortrait } from '../specters/SpecterPortrait';
import { tokenInitials } from '../specters/model';
import { TOOLBAR } from './copy';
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

/** One portrait button per drawn Specter, named by Specter and condition. Bots with no Specter stay in the full rail. */
export function ArenaRailTray({ model, bots, specters, selection, onSelect }: Props) {
  const botById = new Map(bots.map((bot) => [bot.bindingId, bot]));
  return (
    <ul className="sa-arena-tray" aria-label={TOOLBAR.tray}>
      {model.specters
        .filter((specter) => specter.heroId !== null)
        .map((specter) => {
          const record = specters.get(specter.bindingId);
          const bot = botById.get(specter.bindingId);
          const condition = bot === undefined ? null : botCondition(bot.condition).label;
          return (
            <li key={specter.bindingId}>
              <button
                type="button"
                className="sa-arena-tray__button"
                aria-label={condition === null ? specter.displayName : `${specter.displayName}, ${condition}`}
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
