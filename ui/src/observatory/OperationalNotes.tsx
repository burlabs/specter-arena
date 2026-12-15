import type { RosterCollectorV1, RosterNoteV1 } from '../contracts/types';
import { Time } from './Time';
import { collectorWords, noteWords, truncationWords } from './copy';

export interface OperationalNotesProps {
  collector: RosterCollectorV1;
  notes: readonly RosterNoteV1[];
  rosterTruncated: boolean;
  itemCount: number;
  persistFailed: boolean;
}

/** The collector sentence, its start time and the roster notes. Shown in the page header, and in the Arena inside "Operational details". */
export function OperationalNotes({ collector, notes, rosterTruncated, itemCount, persistFailed }: OperationalNotesProps) {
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
        {rosterTruncated && <li>{truncationWords(itemCount)}</li>}
        {persistFailed && <li>Selection won&apos;t be remembered in this browser</li>}
      </ul>
    </>
  );
}
