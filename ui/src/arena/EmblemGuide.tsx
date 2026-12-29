import { useId, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Button } from '../observatory/ui';
import { WAITS, WARBAND } from './copy';
import { EMBLEMS, StatusEmblem } from './StatusEmblem';
import type { EmblemStatus } from './StatusEmblem';

const ORDER: readonly EmblemStatus[] = ['approval', 'question', 'unknown', 'on-watch', 'running', 'resting', 'held', 'down', 'lost', 'done', 'untracked', 'gone'];

/**
 * "What the emblems mean": one dropdown in the Arena header, closed on every visit. It opens over the page, so nothing
 * below it moves and its button stays where it was. Each emblem shows its crest, its name and its meaning, and the two
 * small sizes the map and the list use.
 */
export function EmblemGuide({ warbands = false }: { warbands?: boolean }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Escape' || !open) return;
    event.stopPropagation();
    setOpen(false);
    button.current?.focus();
  };
  return (
    <div className="sa-emblem-guide" onKeyDown={onKeyDown}>
      <Button ref={button} variant="ghost" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((value) => !value)}>
        {WAITS.guideButton}
      </Button>
      <div id={panelId} className="sa-emblem-guide__panel" hidden={!open}>
        <ul className="sa-emblem-guide__list">
          {ORDER.map((status) => (
            <li key={status} className="sa-emblem-guide__item" data-emblem-entry={status}>
              <StatusEmblem status={status} size={64} decorative />
              <b>{EMBLEMS[status].name}</b>
              <span>{EMBLEMS[status].meaning}</span>
              <span className="sa-emblem-guide__sizes" aria-hidden="true">
                <StatusEmblem status={status} size={24} decorative />
                <StatusEmblem status={status} size={16} decorative />
              </span>
            </li>
          ))}
        </ul>
        {warbands && <p>{WARBAND.guide}</p>}
      </div>
    </div>
  );
}
