import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import type { RosterCollectorV1, RosterItemV1, RosterNoteV1, XpSummaryV1 } from '../contracts/types';
import { useSourceMode } from '../host';
import { Time } from '../observatory/Time';
import { OperationalNotes } from '../observatory/OperationalNotes';
import { nameOf as botNameOf } from '../observatory/model';
import { Button, EmptyState, ErrorState } from '../observatory/ui';
import { PARTIAL_ROSTER } from '../work/copy';
import { taskTitle } from '../tasks/copy';
import { ArenaInspector } from './ArenaInspector';
import { ArenaListView } from './ArenaListView';
import { ArenaRail } from './ArenaRail';
import type { SpecterReading } from './ArenaRail';
import { ArenaStats } from './ArenaStats';
import { ArenaToolbar } from './ArenaToolbar';
import { BattlefieldScene } from './BattlefieldScene';
import { BotsOnField } from './BotsOnField';
import { FooterLegend, OperationalDetails } from './OperationalDetails';
import { ARENA } from './copy';
import { criticalStatesOf } from './arenaStatus';
import { drawnModelOf, isDrawn } from './drawn';
import { liveClock } from './frame/animationClock';
import { useArenaSceneFrame } from './frame/useArenaSceneFrame';
import { useScenePlacement } from './useScenePlacement';
import { enemyEffect } from './effectMap';
import { MARKS, mark } from './marks';
import { buildSceneModel } from './sceneModel';
import type { XpReading } from './sceneModel';
import type { ArenaSelection } from './selection';
import { useArenaMemory } from './useArenaMemory';
import type { ArenaMemory } from './useArenaMemory';
import type { ArenaSpecter } from './specterShape';
import { useArenaExchanges } from './useArenaExchanges';
import { useArenaMotion } from './useArenaMotion';
import { cueModeOf, useArenaScene } from './useArenaScene';
import { useLevelUps } from './useLevelUps';
import { useShortTurnCues } from './useShortTurnCues';
import { useSummoning } from './useSummoning';
import { PatrolBoard } from '../patrols/PatrolBoard';
import { PatrolMarks } from '../patrols/PatrolMarks';
import { layoutOf, rateAll } from '../patrols/order';
import { useSchedule } from '../patrols/useSchedule';
import { useArenaWork } from './useArenaWork';
import { NeedsYouBar } from './NeedsYouBar';
import { NeedsYouPanel } from './NeedsYouPanel';
import { usePhone } from './usePhone';
import { useWaits } from './useWaits';
import { useWarbands } from './useWarbands';
import { sceneWaitsOf } from './waits';
import type { ArenaWorkFailure, ArenaWorkSnapshot } from './useArenaWork';

export interface ArenaProps {
  bots: readonly RosterItemV1[];
  complete: boolean;
  collector: RosterCollectorV1;
  rosterRevision: number;
  specters: ReadonlyMap<string, ArenaSpecter>;
  /** Whether the Specters read has finished. While it has not, "no Specter yet" would be a guess. Default `ready`. */
  specterStatus?: SpecterReading;
  xp: ReadonlyMap<string, XpSummaryV1>;
  /** Whether the XP ledger has been read. Without it a bot with no entry would read as Level 1 and 0 XP. Default `ready`. */
  xpStatus?: XpReading;
  /** The XP walk hit its page cap. A bot with no summary then reads as unavailable, never Level 1. Default false. */
  xpTruncated?: boolean;
  /** The bindings the backend says have no Specter. When given, the rail's "No Specter yet" group is exactly these roster bots. */
  unassigned?: ReadonlySet<string>;
  /** Opens the assignment flow for a bot. Without it the rail shows no Assign button. */
  onAssign?: (bindingId: string) => void;
  /** Opens the Roster with this bot selected. Without it the Specter inspector shows no View full profile button. */
  onShowInRoster?: (bindingId: string) => void;
  /** The roster prose the page header no longer shows on the Arena tab; it lives in the footer. Hand-built props may omit it. */
  operational?: ArenaOperational;
  /** Selection and panel state held by the page, so it survives leaving the Arena. Without it the Arena keeps its own and loses it on unmount. */
  memory?: ArenaMemory;
  /** The away card on a phone (FP-68), drawn after the map. It has one place in every state, so it never remounts while the Arena loads. */
  awaySlot?: ReactNode;
}

export interface ArenaOperational {
  notes: readonly RosterNoteV1[];
  rosterTruncated: boolean;
  itemCount: number;
  persistFailed: boolean;
}

/** The inputs of `OperationalNotes` the Arena footer needs besides the collector. */
export const operationalOf = (operational: ArenaOperational | undefined, itemCount: number): ArenaOperational =>
  operational ?? { notes: [], rosterTruncated: false, itemCount, persistFailed: false };

/** On a phone the panel lists this many waits before "Show all N". */
const PHONE_WAITS = 3;

const isTextInput = (target: EventTarget): boolean => target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName));

/** Escape anywhere in the Arena body closes the inspector, unless something closer already used the key. */
export const closeOnEscape = (selected: boolean, close: () => void) => (event: KeyboardEvent<HTMLElement>) => {
  if (event.key !== 'Escape' || !selected || event.defaultPrevented || isTextInput(event.target)) return;
  event.stopPropagation();
  close();
};

export const FAILURE_COPY: Readonly<Record<ArenaWorkFailure, { title: string; body: string }>> = {
  unsupported: { title: ARENA.unsupportedTitle, body: ARENA.unsupportedBody },
  forbidden: { title: ARENA.forbiddenTitle, body: ARENA.forbiddenBody },
  offline: { title: ARENA.offlineTitle, body: ARENA.offlineBody },
  unavailable: { title: ARENA.unavailableTitle, body: ARENA.unavailableBody },
  unexpected: { title: ARENA.unexpectedTitle, body: ARENA.unexpectedBody },
};

/**
 * The live Arena: a read-only projection of the roster, the Specters, the XP ledger and the task list. It starts
 * its own work poll while mounted, so leaving the tab stops the poll and returning is a fresh baseline.
 */
export function ArenaLive({ bots, complete, collector, rosterRevision, specters, specterStatus = 'ready', xp, xpStatus = 'ready', xpTruncated = false, unassigned, onAssign, onShowInRoster, operational, memory, awaySlot = null }: ArenaProps) {
  const mode = useSourceMode();
  const { state, refresh } = useArenaWork();
  const waits = useWaits();
  const warbands = useWarbands();
  const motion = useArenaMotion();
  const schedule = useSchedule();
  const patrols = schedule.state.status === 'ready' ? rateAll(schedule.state.patrols, schedule.ageMs) : [];
  const ownMemory = useArenaMemory();
  const { selection, setSelection, railOpen, setRailOpen, listOpen, setListOpen } = memory ?? ownMemory;
  const [hudHost, setHudHost] = useState<HTMLElement | null>(null);
  const listId = useId();
  const phone = usePhone();
  const needsYou = useRef<HTMLElement>(null);
  const select = (next: ArenaSelection) => setSelection(next);
  const snapshot: ArenaWorkSnapshot | null = state.snapshot;

  const phase = useRef<'none' | 'first' | 'update'>('none');
  const seen = useRef<ArenaWorkSnapshot | null>(null);
  if (snapshot !== null && snapshot !== seen.current) {
    phase.current = seen.current === null ? 'first' : 'update';
    mark(phase.current === 'first' ? MARKS.dataReady : MARKS.updateStart);
    seen.current = snapshot;
  }
  useEffect(() => {
    if (phase.current === 'first') mark(MARKS.firstRender);
    if (phase.current === 'update') mark(MARKS.updateEnd);
    phase.current = 'none';
  }, [snapshot]);

  const models = useMemo(() => {
    if (snapshot === null) return null;
    const inputs = {
      mode,
      nowMs: snapshot.asOfMs,
      roster: bots,
      specters: [...specters.values()],
      xp: [...xp.values()],
      tasks: snapshot.items,
      tasksTruncated: snapshot.truncated,
      xpStatus,
      xpTruncated,
    };
    return { scene: buildSceneModel(inputs), list: buildSceneModel(inputs, Infinity) };
  }, [snapshot, mode, bots, specters, xp, xpStatus, xpTruncated]);
  const collectorPaused = collector.state === 'paused';
  const owners = useMemo(() => new Map((snapshot?.items ?? []).map((item) => [item.taskId, item.bindingId])), [snapshot]);
  const cueMode = cueModeOf({ animate: motion.animate, hidden: document.visibilityState === 'hidden', collectorPaused });
  const celebrations = useArenaScene(models?.scene ?? null, snapshot?.receivedAtMs ?? null, cueMode, owners);
  const shortTurns = useShortTurnCues(xp, xpStatus === 'ready' && !xpTruncated, cueMode);
  const cues = useMemo(() => [...celebrations.cues, ...shortTurns.cues], [celebrations.cues, shortTurns.cues]);
  const completeCue = useCallback(
    (id: string) => {
      celebrations.complete(id);
      shortTurns.complete(id);
    },
    [celebrations.complete, shortTurns.complete],
  );
  const levelUps = useLevelUps(models?.scene ?? null, cueMode);
  const heroKey = (models?.scene.specters ?? []).filter(isDrawn).map((specter) => specter.bindingId).sort().join(',');
  const heroIds = useMemo(() => (heroKey === '' ? [] : heroKey.split(',')), [heroKey]);
  const summoning = useSummoning(heroIds, models !== null, motion.animate && !collectorPaused);
  const exchanges = useArenaExchanges(models?.scene ?? null, motion.animate && !collectorPaused, celebrations.rises, summoning.holdUntil);
  const drawnScene = useMemo(() => (models === null ? null : drawnModelOf(models.scene)), [models]);
  const placement = useScenePlacement(drawnScene);
  const [clock] = useState(() => liveClock(Date.now(), () => performance.now()));
  useArenaSceneFrame({ mode: 'live', target: 'arena', model: models?.scene ?? null, placement, selection, exchanges, cues, summons: summoning.slots, clock, animate: motion.animate && !collectorPaused, onSelect: setSelection });
  const items = useMemo(() => new Map((snapshot?.items ?? []).map((item) => [item.taskId, item])), [snapshot]);
  const drawn = useMemo(() => new Set(models?.scene.enemies.map((enemy) => enemy.workId) ?? []), [models]);

  const selectedSpecter = selection?.kind === 'specter' ? (models?.list.specters.find((s) => s.bindingId === selection.bindingId) ?? null) : null;
  const selectedEnemy = selection?.kind === 'work' ? (models?.list.enemies.find((e) => e.workId === selection.workId) ?? null) : null;
  const selectedTask = selection?.kind === 'work' ? items.get(selection.workId) : undefined;
  const selectedTitle = selection?.kind === 'work' ? (selectedEnemy?.title ?? (selectedTask === undefined ? null : taskTitle(selectedTask))) : null;
  const announcement =
    selectedSpecter !== null
      ? ARENA.selected(selectedSpecter.displayName, ARENA.linked(selectedSpecter.openAttemptIds.length))
      : selectedEnemy !== null
        ? ARENA.selected(selectedEnemy.title, enemyEffect(selectedEnemy).stateText)
        : selectedTitle !== null
          ? ARENA.selected(selectedTitle, 'not on the field')
          : '';

  const nowMs = Date.now();
  const sceneWaits = sceneWaitsOf(waits, nowMs);
  const waitName = (bindingId: string): string => {
    const bot = bots.find((item) => item.bindingId === bindingId);
    return bot === undefined ? ARENA.unknownBot : botNameOf(bot);
  };

  const opsProps = operationalOf(operational, bots.length);
  const status = criticalStatesOf({
    collector,
    rosterComplete: complete,
    coverage: models?.scene.coverage ?? { gaps: 0, unknownBots: 0 },
    workFailure: state.failure,
    workStale: snapshot !== null && state.failure !== null,
    overflow: models?.scene.overflow ?? { enemies: 0, truncated: false },
    xpStatus,
    specterStatus,
  });
  const toolbar = (
    <ArenaToolbar
      mode={mode}
      when={
        snapshot === null ? null : (
          <>
            {`${ARENA.asOf} `}
            <Time ms={snapshot.asOfMs} />
          </>
        )
      }
      items={status}
      list={models === null ? undefined : { open: listOpen, onToggle: () => setListOpen((value) => !value), controls: listId }}
      hudHostRef={phone ? undefined : setHudHost}
    />
  );
  const details = (
    <OperationalDetails>
      <OperationalNotes collector={collector} notes={opsProps.notes} truncated={opsProps.rosterTruncated} itemCount={opsProps.itemCount} persistFailed={opsProps.persistFailed} />
      <p className="sa-help">{ARENA.attackLegend}</p>
      {models !== null && <p className="sa-help">{ARENA.coverage(models.scene.coverage.gaps, models.scene.coverage.unknownBots)}</p>}
      {!complete && <p className="sa-help">{PARTIAL_ROSTER}</p>}
      {models !== null && models.scene.overflow.enemies > 0 && <p className="sa-help">{ARENA.overflow(models.scene.overflow.enemies)}</p>}
      {models !== null && models.scene.overflow.truncated && <p className="sa-help">{ARENA.truncated}</p>}
      {models !== null && (
        <>
          <ArenaStats botsObserved={bots.length} coverageUnknown={models.scene.coverage.unknownBots} committedXp={bots.reduce((sum, bot) => sum + (xp.get(bot.bindingId)?.totalXp ?? 0), 0)} xpReading={xpStatus} />
          <BotsOnField bots={bots} specters={specters} />
        </>
      )}
      <FooterLegend />
    </OperationalDetails>
  );

  let body;
  if (state.status === 'loading') {
    body = <p role="status">{ARENA.loading}</p>;
  } else if (state.status === 'failed') {
    const copy = FAILURE_COPY[state.failure];
    body =
      state.failure === 'unsupported' ? (
        <EmptyState title={copy.title} body={copy.body} />
      ) : (
        <ErrorState title={copy.title} body={copy.body} onRetry={refresh} />
      );
  } else if (bots.length === 0 && complete) {
    body = <EmptyState title={ARENA.emptyRosterTitle} body={ARENA.emptyRosterBody} />;
  } else if (models !== null) {
    const stale = state.failure === null ? null : FAILURE_COPY[state.failure];
    const rail = <ArenaRail model={models.scene} bots={bots} specters={specters} xp={xp} selection={selection} onSelect={select} open={railOpen} onToggle={() => setRailOpen((value) => !value)} specterStatus={specterStatus} unassigned={unassigned} onAssign={onAssign} />;
    body = (
      <>
        {stale !== null && snapshot !== null && (
          <div className="sa-banner" role="alert">
            <span>
              {`${ARENA.staleBanner} `}
              <Time ms={snapshot.receivedAtMs} />
              {`. ${stale.title}.`}
            </span>
            <Button onClick={refresh}>{ARENA.retry}</Button>
          </div>
        )}
        <div className="sa-arena-body" onKeyDown={closeOnEscape(selection !== null, () => setSelection(null))}>
          {waits !== null && <NeedsYouPanel waits={waits} nameOf={waitName} nowMs={nowMs} limit={phone ? PHONE_WAITS : undefined} panelRef={needsYou} />}
          <div className={`sa-arena-layout${railOpen ? '' : ' sa-is-rail-collapsed'}${selection === null ? ' sa-is-inspector-collapsed' : ''}`}>
            {!phone && rail}
            <BattlefieldScene model={models.scene} selection={selection} onSelect={select} motion={motion} cues={cues} celebrating={celebrations.celebrating} onCueComplete={completeCue} levelUps={levelUps} exchanges={exchanges} collectorPaused={collectorPaused} summons={summoning} hudHost={hudHost} placement={placement} waits={sceneWaits} warbands={warbands} patrolMarks={<PatrolMarks items={layoutOf(patrols, Date.now()).marked} />} />
            {phone && rail}
            <ArenaInspector
              selection={selection}
              list={models.list}
              bots={bots}
              collector={collector}
              rosterRevision={rosterRevision}
              specters={specters}
              xp={xp}
              items={items}
              warbands={warbands}
              open={selection !== null}
              onSelect={select}
              onShowInRoster={onShowInRoster}
              onClose={() => setSelection(null)}
            />
          </div>
          <div id={listId}>{listOpen && <ArenaListView model={models.list} bots={bots} items={items} drawn={drawn} selection={selection} onSelect={select} />}</div>
          {phone && waits !== null && waits.items.length > 0 && <NeedsYouBar count={waits.items.length} hot={sceneWaits.hot.size > 0} target={needsYou} />}
        </div>
      </>
    );
  }

  return (
    <div className="sa-arena" role="region" aria-label={ARENA.region}>
      <h2 className="sa-visually-hidden">{ARENA.region}</h2>
      {toolbar}
      {body}
      {awaySlot}
      {/* FP-67: the closed patrol board shares the footer's row, so the map keeps its share of the Arena (F2-1). */}
      <div className="sa-arena-foot">
        {models !== null && <PatrolBoard state={schedule.state} rated={patrols} nowMs={Date.now()} />}
        {details}
      </div>
      <p className="sa-visually-hidden" role="status" aria-live="polite">
        {announcement}
      </p>
    </div>
  );
}
