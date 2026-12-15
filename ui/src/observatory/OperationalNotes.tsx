import type { RosterCollectorV1, RosterNoteV1 } from '../contracts/types';
import { Time } from './Time';
import { collectorWords, noteWords, truncationWords } from './copy';

export interface OperationalNotesProps {
  collector: RosterCollectorV1;
  notes: readonly RosterNoteV1[];
  truncated: boolean;
  itemCount: number;
  persistFailed: boolean;
}

/** The collector sentence, its Since time and the roster notes. The page header shows it inline; the Arena shows it in its footer. */
export function OperationalNotes({ collector, notes, truncated, itemCount, persistFailed }: OperationalNotesProps) {
  return (
    <>
      <p className="sa-collector" role="status">
        {collectorWords(collector.state, collector.reasonCode)}
        {collector.sinceMs !== null && (
          <>
            {' '}
            Since <Time ms={collector.sinceMs} />.
          </>
        )}
      </p>
      <ul className="sa-notes" aria-label="Notes">
        {notes.map((note) => (
          <li key={note.code}>{noteWords(note.code, note.count)}</li>
        ))}
        {truncated && <li>{truncationWords(itemCount)}</li>}
        {persistFailed && <li>Selection won&apos;t be remembered in this browser</li>}
      </ul>
    </>
  );
}
