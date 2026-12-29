import { useState } from 'react';
import type { ReactNode } from 'react';

interface Props {
  title: string;
  /** Called once, the first time the section is opened. */
  onFirstOpen?: () => void;
  children: ReactNode;
}

/** A native `<details>` whose body mounts only after the first open, so a hook inside it does not run, or fetch, until then. */
export function Disclosure({ title, onFirstOpen, children }: Props) {
  const [opened, setOpened] = useState(false);
  return (
    <details
      className="sa-arena-disclosure"
      onToggle={(event) => {
        if (!event.currentTarget.open || opened) return;
        setOpened(true);
        onFirstOpen?.();
      }}
    >
      <summary>{title}</summary>
      {opened && <div className="sa-arena-disclosure__body">{children}</div>}
    </details>
  );
}
