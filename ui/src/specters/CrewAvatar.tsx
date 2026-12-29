import { useId, useState } from 'react';
import { Button } from '../observatory/ui';
import { avatarPackUrl } from './avatarPack';
import { SHOWCASE } from './copy';

interface Props {
  heroId: string;
  heroName: string;
}

/**
 * One concise button; the pack link and its fallback address open only on request. The app links to the pack and never installs it
 * or changes any avatar.
 */
export function CrewAvatar({ heroId, heroName }: Props) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <div className="sa-showcase__pack">
      <Button aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((value) => !value)}>
        {SHOWCASE.crewAvatar}
      </Button>
      <div id={panelId} className="sa-showcase__pack-body" hidden={!open}>
        <p>{SHOWCASE.avatarPackLine}</p>
        <a href={avatarPackUrl(heroId)} target="_blank" rel="noopener noreferrer">
          {SHOWCASE.avatarPackLink(heroName)}
        </a>
        <p className="sa-help">
          {SHOWCASE.avatarPackCopy} <code>{avatarPackUrl(heroId)}</code>
        </p>
      </div>
    </div>
  );
}
