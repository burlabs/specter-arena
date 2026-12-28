import { useCallback, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArenaLive } from './ArenaLive';
import type { ArenaProps } from './ArenaLive';
import { ArenaRecapView } from './ArenaRecapView';
import { EmblemGuide } from './EmblemGuide';
import { RecapModeBar } from './RecapModeBar';
import type { ArenaMode } from './recapCopy';

/**
 * The Arena tab: `Live | Today | Yesterday | This week`. Live is where it opens and is not remembered. Choosing a recap
 * unmounts the live arena and with it its poll; choosing Live mounts a fresh one, which starts from a new baseline and
 * celebrates nothing it did not watch happen. The mode bar is drawn into `modesHost` (the page header's free middle) when
 * the page gives one, so it costs the map no row of its own. The emblem guide button goes there too, beside it.
 */
export function ArenaView({ modesHost = null, ...props }: ArenaProps & { modesHost?: HTMLElement | null }) {
  const [mode, setMode] = useState<ArenaMode>('live');
  const [unsupported, setUnsupported] = useState(false);
  const exit = useCallback(() => setMode('live'), []);
  const noRecaps = useCallback(() => {
    setUnsupported(true);
    setMode('live');
  }, []);
  const modeBar = (
    <>
      <RecapModeBar value={mode} onChange={setMode} unsupported={unsupported} />
      <EmblemGuide />
    </>
  );
  return (
    <>
      {modesHost === null ? modeBar : createPortal(modeBar, modesHost)}
      {mode === 'live' ? <ArenaLive {...props} /> : <ArenaRecapView {...props} kind={mode} onExit={exit} onUnsupported={noRecaps} />}
    </>
  );
}
