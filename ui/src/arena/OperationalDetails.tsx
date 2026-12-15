import { useState } from 'react';
import type { ReactNode } from 'react';
import { OperationalLegend } from '../observatory/OperationalLegend';
import { OPS } from './copy';

/** The quiet footer: routine prose, legends and counts that do not need to be on screen while the map is the work. Native `<details>`, closed by default; opening it only changes what is shown. */
export function OperationalDetails({ children }: { children: ReactNode }) {
  return (
    <details className="sa-ops">
      <summary>{OPS.summary}</summary>
      <div className="sa-ops__body">{children}</div>
    </details>
  );
}

/** The state legend with its own open state, so a disclosure inside the footer never touches the page's. */
export function FooterLegend() {
  const [open, setOpen] = useState(false);
  return <OperationalLegend open={open} onToggle={() => setOpen((value) => !value)} />;
}
