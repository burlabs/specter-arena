import { WARBAND } from './copy';
import { elapsedWords } from './waits';
import { helpersOf, totalsOf } from './warbands';
import type { WarbandsView } from './warbands';

/**
 * The inspector's list of every helper of one Bot and its state. Absent when the Bot has none. Only a wait and a rest have a
 * length, as of the answer: the store keeps no start of the current run.
 */
export function WarbandSection({ bindingId, warbands }: { bindingId: string; warbands?: WarbandsView | null }) {
  const members = helpersOf(warbands, bindingId);
  return !warbands || members.length === 0 ? null : (
    <section className="sa-arena-section">
      <h3>{`Warband of ${totalsOf(members)}`}</h3>
      <ul className="sa-arena-plain">
        {members.map(({ memberId, state, sinceMs }, index) => (
          <li key={memberId}>{`Helper ${index + 1}: ${state}${sinceMs === null ? '' : ` for ${elapsedWords(warbands.asOfMs - sinceMs)}`}`}</li>
        ))}
      </ul>
      {warbands.stale && <p className="sa-help">{WARBAND.stale}</p>}
    </section>
  );
}
