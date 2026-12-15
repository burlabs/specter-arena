import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import { OperationalLegend } from '../observatory/OperationalLegend';
import { STATUS, TOOLBAR } from './copy';
import type { ArenaStatusItem } from './arenaStatus';

interface Props {
  /** Every active warning, in full. The toolbar chip shows only the first. */
  status: readonly ArenaStatusItem[];
  children: ReactNode;
}

/**
 * The routine prose, counts and legends the Arena used to print above the map. Closed by default; its contents are
 * always mounted, so opening it reads nothing new and restarts nothing.
 */
export function OperationalDetails({ status, children }: Props) {
  const warningsId = useId();
  return (
    <details className="sa-ops">
      <summary>{TOOLBAR.details}</summary>
      <div className="sa-ops__body">
        {status.length > 0 && (
          <section aria-labelledby={warningsId}>
            <h3 id={warningsId}>{TOOLBAR.activeWarnings}</h3>
            <ul className="sa-ops__warnings">
              {status.map((item) => (
                <li key={item.code} data-severity={item.severity}>
                  {item.text}
                </li>
              ))}
            </ul>
          </section>
        )}
        {status.length === 0 && <p className="sa-help">{STATUS.none}</p>}
        {children}
      </div>
    </details>
  );
}

/** The state legend with its own open state, so folding the footer does not touch the page's legend state. */
export function FooterLegend() {
  const [open, setOpen] = useState(false);
  return <OperationalLegend open={open} onToggle={() => setOpen((value) => !value)} />;
}
