import { useCallback, useState } from 'react';
import { createPortal } from 'react-dom';
import { awayPeriodOf, readLastVisit, useLastVisitClock } from '../observatory/lastVisit';
import { ArenaLive } from './ArenaLive';
import { AwayCard } from './AwayCard';
import type { AwayCardProps } from './AwayCard';
import type { AwayPeriod } from '../observatory/lastVisit';
import type { ArenaProps } from './ArenaLive';
import { ArenaRecapView } from './ArenaRecapView';
import { EmblemGuide } from './EmblemGuide';
import { usePhone } from './usePhone';
import { usePastWaits } from './usePastWaits';
import { useWarbands } from './useWarbands';
import { useWaits } from './useWaits';
import { PatrolsNow } from '../patrols/PatrolsNow';
import { RecapModeBar } from './RecapModeBar';
import type { ArenaMode } from './recapCopy';

/** The card with the open waits now and the waits of its period, both from `GET /api/waits`. Mounted only while the card shows, so the poll stops with it. */
function AwayCardWithWaits(props: Omit<AwayCardProps, 'needYouNow' | 'waited' | 'patrols'>) {
  const waits = useWaits();
  const waited = usePastWaits(props.period);
  return <AwayCard {...props} needYouNow={waits === null ? undefined : waits.items.length} waited={waited} patrols={<PatrolsNow />} />;
}

/**
 * The Arena tab: `Live | Today | Yesterday | This week`. Live is where it opens and is not remembered. Choosing a recap
 * unmounts the live arena and with it its poll; choosing Live mounts a fresh one, which starts from a new baseline and
 * celebrates nothing it did not watch happen. The mode bar is drawn into `modesHost` (the page header's free middle) when
 * the page gives one, so it costs the map no row of its own. The emblem guide button goes there too, beside it.
 */
export function ArenaView({ modesHost = null, ...props }: ArenaProps & { modesHost?: HTMLElement | null }) {
  const [mode, setMode] = useState<ArenaMode>('live');
  const phone = usePhone();
  const warbands = useWarbands();
  // Read once, before any effect: the clock below writes the new time only after this has read the old one. Held here
  // and not in ArenaLive, which unmounts whenever a recap opens, so the card would come back after Play it back.
  const [away, setAway] = useState(() => {
    const now = Date.now();
    return awayPeriodOf(readLastVisit(now), now);
  });
  const [dismissed, setDismissed] = useState(false);
  const [played, setPlayed] = useState<{ fromMs: number; toMs: number } | null>(null);
  // A tab left open in the background, or a laptop that slept, is an absence too: the next one brings a dismissed card back (AC12).
  const comeBack = useCallback((period: AwayPeriod) => {
    setAway(period);
    setDismissed(false);
  }, []);
  useLastVisitClock(mode === 'live', comeBack);
  const play = useCallback((period: { fromMs: number; toMs: number }) => {
    setPlayed(period);
    setMode('away');
  }, []);
  const dismiss = useCallback(() => setDismissed(true), []);
  const [unsupported, setUnsupported] = useState(false);
  const exit = useCallback(() => setMode('live'), []);
  const noRecaps = useCallback(() => {
    setUnsupported(true);
    setMode('live');
  }, []);
  const modeBar = (
    <>
      <RecapModeBar value={mode} onChange={setMode} unsupported={unsupported} />
      <EmblemGuide warbands={warbands !== null} />
    </>
  );
  const awayCard = away !== null && !dismissed ? <AwayCardWithWaits key={away.fromMs} period={away} bots={props.bots} specters={props.specters} onPlay={play} onDismiss={dismiss} compact={phone} /> : null;
  return (
    <>
      {modesHost === null ? modeBar : createPortal(modeBar, modesHost)}
      {mode === 'live' && !phone && awayCard}
      {mode === 'live' ? <ArenaLive {...props} awaySlot={phone ? awayCard : null} /> : <ArenaRecapView {...props} kind={mode} period={mode === 'away' ? (played ?? undefined) : undefined} onExit={exit} onUnsupported={noRecaps} />}
    </>
  );
}
