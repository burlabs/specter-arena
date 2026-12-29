import { useEffect, useState } from 'react';
import type { RefObject } from 'react';
import { Button } from '../observatory/ui';
import { WAITS } from './copy';
import { StatusEmblem } from './StatusEmblem';

interface Props {
  count: number;
  /** Any wait is past five minutes: the edge is brighter. */
  hot: boolean;
  /** The Needs you panel. */
  target: RefObject<HTMLElement | null>;
}

/**
 * Phone only, mounted while a wait is open: a way back to the Needs you panel, drawn only while that panel is off
 * screen. Not a live region, because the panel already announces. Without an observer it stays hidden.
 */
export function NeedsYouBar({ count, hot, target }: Props) {
  const [away, setAway] = useState(false);
  useEffect(() => {
    if (target.current === null || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entries) => setAway(entries.at(-1)?.isIntersecting === false));
    observer.observe(target.current);
    return () => observer.disconnect();
  }, [target]);
  if (!away) return null;
  const show = () => {
    target.current?.scrollIntoView();
    target.current?.querySelector('button')?.focus({ preventScroll: true });
  };
  return (
    <Button className={`sa-button sa-needs-bar${hot ? ' sa-is-hot' : ''}`} onClick={show}>
      <StatusEmblem status="approval" size={24} decorative />
      {`${WAITS.panelHeading} ${count}`}
    </Button>
  );
}
