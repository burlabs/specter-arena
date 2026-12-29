import { useId, useState } from 'react';
import type { Ref } from 'react';
import { chatPath, useHostNavigate } from '../host';
import { Button } from '../observatory/ui';
import { WAITS } from './copy';
import { StatusEmblem } from './StatusEmblem';
import type { WaitsView } from './useWaits';
import { HOT_MS, elapsedMs, elapsedWords, emblemOf } from './waits';

interface Props {
  waits: WaitsView;
  /** The Bot's display name for a binding id. */
  nameOf: (bindingId: string) => string;
  /** The browser clock at render, used only for the time since the answer arrived. */
  nowMs: number;
  /** How many waits to list before "Show all N" (FP-68). Freed rows do not count. Absent lists every wait. */
  limit?: number;
  /** The panel itself, for the phone bar. */
  panelRef?: Ref<HTMLElement>;
}

const reasonOf = (wait: WaitsView['items'][number]): string => (wait.source === 'helper' ? WAITS.helperReason : WAITS.reason)[wait.reasonCode];

/** The list, and a status line that is on the page before its first words: a screen reader may miss text that arrives together with its live region. */
export function NeedsYouPanel(props: Props) {
  return (
    <>
      <NeedsYouList {...props} />
      <p className="sa-visually-hidden" role="status" aria-live="polite">
        {WAITS.announce(props.waits.fresh.map((wait) => `${props.nameOf(wait.bindingId)}: ${reasonOf(wait)}`))}
      </p>
    </>
  );
}

/**
 * "Needs you": one button per open wait, longest first, each opening that exact chat in Crew. The app never approves
 * or answers anything (FP-65 D-2). Absent while nothing waits. Only waits first seen in the newest read are announced.
 */
function NeedsYouList({ waits, nameOf, nowMs, limit = Infinity, panelRef }: Props) {
  const navigate = useHostNavigate();
  const hintId = useId();
  const [all, setAll] = useState(false);
  if (waits.items.length === 0 && waits.freed.length === 0) return null;
  const since = nowMs - waits.receivedAtMs;
  const firstHot = waits.items.find((wait) => elapsedMs(wait, waits.asOfMs, since) >= HOT_MS)?.waitId ?? null;
  return (
    <section ref={panelRef} className="sa-needs-you" aria-label={WAITS.panelHeading}>
      <h3 className="sa-needs-you__head">
        {WAITS.panelHeading}
        {waits.items.length > 0 && <span className="sa-needs-you__count">{waits.items.length}</span>}
      </h3>
      <ul className="sa-needs-you__list">
        {waits.items.slice(0, all ? undefined : limit).map((wait) => {
          const name = nameOf(wait.bindingId);
          const reason = reasonOf(wait);
          const elapsed = elapsedWords(elapsedMs(wait, waits.asOfMs, since));
          return (
            <li key={wait.waitId}>
              <button
                type="button"
                className={`sa-needs-you__row${wait.waitId === firstHot ? ' sa-is-hot' : ''}`}
                data-wait={wait.waitId}
                aria-describedby={hintId}
                onClick={() => navigate(chatPath(wait.chatKey))}
              >
                <StatusEmblem status={emblemOf(wait.reasonCode)} size={24} decorative />
                <span className="sa-needs-you__text">
                  <b>{name}</b> <small>{reason}</small>
                </span>{' '}
                <span className="sa-needs-you__time">{elapsed}</span>
              </button>
            </li>
          );
        })}
        {waits.freed.map((wait) => (
          <li key={`freed-${wait.waitId}`} className="sa-needs-you__freed" data-freed={wait.waitId}>
            <span className="sa-needs-you__text">
              <b>{nameOf(wait.bindingId)}</b>
              <small>{WAITS.freed}</small>
            </span>
          </li>
        ))}
      </ul>
      {waits.items.length > limit && (
        <Button aria-expanded={all} onClick={() => setAll((value) => !value)}>
          {all ? WAITS.showFewer : WAITS.showAll(waits.items.length)}
        </Button>
      )}
      {waits.stale && <p className="sa-help">{WAITS.stale}</p>}
      {waits.unknownCount > 0 && <p className="sa-help">{WAITS.unknown(waits.unknownCount)}</p>}
      <p id={hintId} className="sa-visually-hidden">
        {WAITS.rowHint}
      </p>
    </section>
  );
}
