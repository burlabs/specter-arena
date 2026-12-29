import type { CSSProperties, ReactNode } from 'react';
import { useMemo } from 'react';
import type { RosterItemV1 } from '../contracts/types';
import { Time } from '../observatory/Time';
import { Button } from '../observatory/ui';
import type { AwayPeriod } from '../observatory/lastVisit';
import { SpecterPortrait } from '../specters/SpecterPortrait';
import { MAX_CSS_VAR_URL_CHARS } from './BattlefieldScene';
import { Disclosure } from './Disclosure';
import { awayCountsOf } from './awayCounts';
import { AWAY } from './awayCopy';
import { spanWords } from './recapCopy';
import { asPortraitRecord } from './specterShape';
import type { ArenaSpecter } from './specterShape';
import { StatusEmblem } from './StatusEmblem';
import { WAITS } from './copy';
import type { PastWaits } from './usePastWaits';
import { useRecap } from './useRecap';
import { useSceneAsset } from './useSceneAsset';

export interface AwayCardProps {
  period: AwayPeriod;
  bots: readonly RosterItemV1[];
  specters: ReadonlyMap<string, ArenaSpecter>;
  /** Opens the recap player on exactly this period. */
  onPlay: (period: { fromMs: number; toMs: number }) => void;
  onDismiss: () => void;
  /** Open waits now (`GET /api/waits`). Absent means the waits route is missing: the line is not drawn, never zero. */
  needYouNow?: number;
  /** The waits of this period (`GET /api/waits?fromMs&toMs`). Absent or null leaves out the count and the column, never zero. */
  waited?: PastWaits | null;
  /** The "Patrols now" line (FP-67). It draws nothing when there is no schedule to read. */
  patrols?: ReactNode;
  /** On a phone (FP-68) the per-Specter table waits behind a closed "By Specter" toggle. */
  compact?: boolean;
}

/** A winged crest drawn inline: the outline says what the count is, the glyph says which. No raster art. */
function Crest({ shape, glyph, tone }: { shape: string; glyph: string; tone: string }) {
  return (
    <svg className={`sa-away__crest sa-away__crest--${tone}`} viewBox="0 0 24 24" width="40" height="40" aria-hidden="true" focusable="false">
      <path d="M2 8c3 0 4 2 4 5-2-1-4-1-4-5Zm20 0c-3 0-4 2-4 5 2-1 4-1 4-5Z" />
      <path className="sa-away__shape" d={shape} />
      <path d={glyph} />
    </svg>
  );
}

const SHIELD = 'M12 3 18 5v6c0 4-2.6 7-6 8.6C8.6 18 6 15 6 11V5Z';
const DIAMOND = 'M12 3 20 12 12 21 4 12Z';
const HEXAGON = 'M7 4h10l5 8-5 8H7l-5-8Z';
const HOURGLASS = 'M9 8h6M9 16h6M10 8c0 3 4 5 4 8M14 8c0 3-4 5-4 8';
const FLAG = 'M9 8v8M9 8h6l-1.5 2L15 12H9';
const BOLT = 'M13 7 10 12h4l-3 5';

const cssUrl = (url: string): string | null => (url.length > MAX_CSS_VAR_URL_CHARS ? null : `url("${url}")`);

/**
 * What happened while the owner was away, from the one recap the app already reads. It states how runs ended and says
 * nothing about whether the work was good. Absent parts (waiting figures, patrols) are left out, never shown as zero.
 */
export function AwayCard({ period, bots, specters, onPlay, onDismiss, needYouNow, waited = null, patrols = null, compact = false }: AwayCardProps) {
  const { state, refresh } = useRecap('away', period);
  const map = useSceneAsset('arena-map');
  const names = useMemo(() => new Map(bots.map((bot) => [bot.bindingId, bot.displayName ?? bot.bindingId])), [bots]);
  const recap = state.recap;
  const counts = useMemo(() => (recap === null ? null : awayCountsOf(recap, names)), [recap, names]);

  if (state.status === 'loading' || (state.status === 'failed' && state.failure === 'unsupported')) return null;
  const dismiss = <Button onClick={onDismiss}>{AWAY.dismiss}</Button>;
  const shell = (children: ReactNode, style?: CSSProperties) => (
    <section className="sa-away" aria-label={AWAY.title} style={style}>
      {children}
    </section>
  );
  if (state.status === 'failed' || recap === null || counts === null) {
    return shell(
      <div className="sa-away__line" role="status">
        <p>{AWAY.failed}</p>
        <span className="sa-away__actions">
          <Button onClick={refresh}>{AWAY.retry}</Button>
          {dismiss}
        </span>
      </div>,
    );
  }

  const mapUrl = map.status === 'ready' ? cssUrl(map.art.url) : null;
  const style = (mapUrl === null ? undefined : { '--sa-away-map': mapUrl }) as CSSProperties | undefined;
  const play = <Button onClick={() => onPlay({ fromMs: recap.fromMs, toMs: recap.toMs })}>{AWAY.play}</Button>;
  const banner = (
    <div className="sa-away__banner">
      <h3>{AWAY.title}</h3>
      <p>
        {`${spanWords(recap.toMs - recap.fromMs)}, ${AWAY.since} `}
        <Time ms={recap.fromMs} />
      </p>
      {period.capped && <p className="sa-away__note">{AWAY.capped}</p>}
    </div>
  );

  if (counts.truncated) {
    return shell(
      <>
        {banner}
        <p className="sa-away__line" role="status">
          {AWAY.tooBusy}
        </p>
        <div className="sa-away__foot">
          <span className="sa-away__actions">
            {play}
            {dismiss}
          </span>
        </div>
      </>,
      style,
    );
  }

  if (counts.ended === 0 && counts.stillGoing === 0 && (needYouNow ?? 0) === 0 && (waited === null || waited.total + waited.unknownCount === 0)) {
    return shell(
      <>
        {banner}
        <div className="sa-away__line">
          <p>{AWAY.nothing}</p>
          {patrols}
          {dismiss}
        </div>
      </>,
      style,
    );
  }

  const minutes = Math.round(counts.notCollectedMs / 60_000);
  const perBot = waited === null || waited.truncated ? null : waited.byBot;
  const table =
    counts.busiest.length === 0 ? null : (
      <table className="sa-away__table">
        <thead>
          <tr>
            <th scope="col">{AWAY.busiest}</th>
            <th scope="col">{AWAY.bot}</th>
            <th scope="col">{AWAY.ended}</th>
            <th scope="col">{AWAY.cleanly}</th>
            <th scope="col">{AWAY.otherwise}</th>
            {perBot !== null && <th scope="col">{AWAY.waitedColumn}</th>}
          </tr>
        </thead>
        <tbody>
          {counts.busiest.map((row) => {
            const specter = specters.get(row.bindingId);
            return (
              <tr key={row.bindingId}>
                <th scope="row">
                  {specter !== undefined && <SpecterPortrait specter={asPortraitRecord(specter)} size="sm" decorative />}
                  <span>{specter?.displayName ?? AWAY.noSpecter}</span>
                </th>
                <td data-label={AWAY.bot}>{row.botName}</td>
                <td data-label={AWAY.ended}>{row.ended}</td>
                <td data-label={AWAY.cleanly}>{row.cleanly}</td>
                <td data-label={AWAY.otherwise}>{row.otherwise}</td>
                {perBot !== null && <td data-label={AWAY.waitedColumn}>{perBot.get(row.bindingId) ?? 0}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    );
  return shell(
    <>
      {banner}
      <div className="sa-away__body">
        <ul className="sa-away__counts" aria-label={AWAY.countsLabel}>
          {needYouNow !== undefined && (
            <li>
              <StatusEmblem status="approval" size={28} decorative />
              <b>{needYouNow}</b>
              <span>{AWAY.needYouNow}</span>
            </li>
          )}
          {waited !== null && (
            <li>
              <Crest shape={HEXAGON} glyph={HOURGLASS} tone="waited" />
              <b>{waited.truncated ? `${waited.total}+` : waited.total}</b>
              <span>{AWAY.waited}</span>
              {waited.unknownCount > 0 && <small>{WAITS.unknown(waited.unknownCount)}</small>}
            </li>
          )}
          <li>
            <Crest shape={SHIELD} glyph={FLAG} tone="ended" />
            <b>{counts.ended}</b>
            <span>{AWAY.ended}</span>
            <small>{AWAY.split(counts.cleanly, counts.otherwise)}</small>
          </li>
          <li>
            <Crest shape={DIAMOND} glyph={BOLT} tone="going" />
            <b>{counts.stillGoing}</b>
            <span>{AWAY.going}</span>
          </li>
        </ul>
        {table !== null && (compact ? <Disclosure title={AWAY.bySpecter}>{table}</Disclosure> : table)}
      </div>
      <div className="sa-away__foot">
        {patrols}
        {counts.notCollectedMs > 0 && (
          <p className="sa-away__gap">
            <StatusEmblem status="unknown" size={20} decorative className="sa-away__unknown" />
            {AWAY.gap(minutes)}
          </p>
        )}
        <span className="sa-away__actions">
          {play}
          {dismiss}
        </span>
      </div>
    </>,
    style,
  );
}
