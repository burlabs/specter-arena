import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { RosterCollectorV1, RosterItemV1, RosterNoteV1, XpSummaryV1 } from '../contracts/types';
import { useSourceMode } from '../host';
import { Time } from '../observatory/Time';
import { OperationalNotes } from '../observatory/OperationalNotes';
import { Button, EmptyState, ErrorState } from '../observatory/ui';
import { PARTIAL_ROSTER } from '../work/copy';
import { taskTitle } from '../tasks/copy';
import { ArenaInspector } from './ArenaInspector';
import { ArenaListView } from './ArenaListView';
import { ArenaRail } from './ArenaRail';
import { ArenaToolbar } from './ArenaToolbar';
import { FooterLegend, OperationalDetails } from './OperationalDetails';
import { criticalStatesOf } from './arenaStatus';
import type { SpecterReading } from './ArenaRail';
import { ArenaStats } from './ArenaStats';
import { BattlefieldScene, isDrawn } from './BattlefieldScene';
import { BotsOnField } from './BotsOnField';
import { ModeBadge } from './ModeBadge';
import { ARENA } from './copy';
import { enemyEffect } from './effectMap';
import { MARKS, mark } from './marks';
import { buildSceneModel } from './sceneModel';
import type { XpReading } from './sceneModel';
import type { ArenaSelection } from './selection';
import type { ArenaSpecter } from './specterShape';
import { useArenaExchanges } from './useArenaExchanges';
import { useArenaMotion } from './useArenaMotion';
import { useArenaScene } from './useArenaScene';
import { useSummoning } from './useSummoning';
import { useArenaWork } from './useArenaWork';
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
  /** The bindings the backend says have no Specter. When given, the rail's "No Specter yet" group is exactly these roster bots. */
  unassigned?: ReadonlySet<string>;
  /** Opens the assignment flow for a bot. Without it the rail shows no Assign button. */
  onAssign?: (bindingId: string) => void;
  /** Opens the Roster with this bot selected. Not used by the Arena itself yet. */
  onShowInRoster?: (bindingId: string) => void;
  /** The roster notes the page header shows in other sections; the Arena shows them under "Operational details". */
  operational?: ArenaOperational;
}

export interface ArenaOperational {
  notes: readonly RosterNoteV1[];
  rosterTruncated: boolean;
  itemCount: number;
  persistFailed: boolean;
}

const NO_COVERAGE = { gaps: 0, unknownBots: 0 };
const NO_OVERFLOW = { enemies: 0, truncated: false };
const NO_OPERATIONAL: ArenaOperational = { notes: [], rosterTruncated: false, itemCount: 0, persistFailed: false };

/** An Escape inside a field, a select or an open dialog belongs to that control, not to the inspector. */
const ownsEscape = (target: EventTarget): boolean => target instanceof Element && target.closest('input, textarea, select, dialog[open]') !== null;

/** Closes the inspector on Escape from anywhere in the Arena, unless a control inside already handled it. */
export function escapeCloses(event: KeyboardEvent<HTMLElement>, selected: boolean, close: () => void): void {
  if (event.key !== 'Escape' || !selected || event.defaultPrevented || ownsEscape(event.target)) return;
  event.stopPropagation();
  close();
}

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
export function ArenaLive({ bots, complete, collector, rosterRevision, specters, specterStatus = 'ready', xp, xpStatus = 'ready', unassigned, onAssign, operational = NO_OPERATIONAL }: ArenaProps) {
  const mode = useSourceMode();
  const { state, refresh } = useArenaWork();
  const motion = useArenaMotion();
  const [selection, setSelection] = useState<ArenaSelection | null>(null);
  const [railOpen, setRailOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const listId = useId();
  const select = setSelection;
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
    };
    return { scene: buildSceneModel(inputs), list: buildSceneModel(inputs, Infinity) };
  }, [snapshot, mode, bots, specters, xp, xpStatus]);
  const celebrations = useArenaScene(models?.scene ?? null, snapshot?.receivedAtMs ?? null, motion.animate);
  const collectorPaused = collector.state === 'paused';
  const heroKey = (models?.scene.specters ?? []).filter(isDrawn).map((specter) => specter.bindingId).sort().join(',');
  const heroIds = useMemo(() => (heroKey === '' ? [] : heroKey.split(',')), [heroKey]);
  const summoning = useSummoning(heroIds, models !== null, motion.animate && !collectorPaused);
  const exchanges = useArenaExchanges(models?.scene ?? null, motion.animate && !collectorPaused, celebrations.rises, summoning.holdUntil);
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

  const status = criticalStatesOf({
    collector,
    rosterComplete: complete,
    coverage: models?.scene.coverage ?? NO_COVERAGE,
    workFailure: state.failure,
    workStale: snapshot !== null && state.failure !== null,
    overflow: models?.scene.overflow ?? NO_OVERFLOW,
    xpStatus,
    specterStatus,
  });
  const showsField = state.status === 'ready' && models !== null && !(bots.length === 0 && complete);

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
        <div className={`sa-arena-layout${railOpen ? '' : ' sa-is-rail-collapsed'}${selection === null ? ' sa-is-inspector-collapsed' : ''}`}>
          <ArenaRail model={models.scene} bots={bots} specters={specters} xp={xp} selection={selection} onSelect={select} open={railOpen} onToggle={() => setRailOpen((value) => !value)} specterStatus={specterStatus} unassigned={unassigned} onAssign={onAssign} />
          <BattlefieldScene model={models.scene} selection={selection} onSelect={select} motion={motion} cues={celebrations.cues} celebrating={celebrations.celebrating} onCueComplete={celebrations.complete} exchanges={exchanges} collectorPaused={collectorPaused} summons={summoning} />
          <ArenaInspector
            selection={selection}
            list={models.list}
            bots={bots}
            collector={collector}
            rosterRevision={rosterRevision}
            specters={specters}
            xp={xp}
            items={items}
            open={selection !== null}
            onSelect={select}
            onClose={() => setSelection(null)}
          />
        </div>
        {listOpen && (
          <div id={listId}>
            <ArenaListView model={models.list} bots={bots} items={items} drawn={drawn} selection={selection} onSelect={select} />
          </div>
        )}
      </>
    );
  }

  return (
    <div className="sa-arena" role="region" aria-label={ARENA.region} onKeyDown={(event) => escapeCloses(event, selection !== null, () => setSelection(null))}>
      <h2 className="sa-visually-hidden">Arena</h2>
      <ArenaToolbar
        lead={
          <>
            <ModeBadge mode={mode} />
            {snapshot !== null && (
              <span>
                {`${ARENA.asOf} `}
                <Time ms={snapshot.asOfMs} />
              </span>
            )}
          </>
        }
        status={status}
        listOpen={listOpen}
        listId={listId}
        onToggleList={showsField ? () => setListOpen((value) => !value) : undefined}
      />
      {body}
      <OperationalDetails status={status}>
        <OperationalNotes collector={collector} notes={operational.notes} rosterTruncated={operational.rosterTruncated} itemCount={operational.itemCount} persistFailed={operational.persistFailed} />
        <p className="sa-help">{ARENA.attackLegend}</p>
        {models !== null && <p className="sa-help">{ARENA.coverage(models.scene.coverage.gaps, models.scene.coverage.unknownBots)}</p>}
        {!complete && <p className="sa-help">{PARTIAL_ROSTER}</p>}
        {models !== null && models.scene.overflow.truncated && <p className="sa-help">{ARENA.truncated}</p>}
        {showsField && models !== null && (
          <ArenaStats botsObserved={bots.length} coverageUnknown={models.scene.coverage.unknownBots} committedXp={[...xp.values()].reduce((sum, summary) => sum + summary.totalXp, 0)} xpReading={xpStatus} />
        )}
        {showsField && <BotsOnField bots={bots} specters={specters} />}
        <FooterLegend />
      </OperationalDetails>
      <p className="sa-visually-hidden" role="status" aria-live="polite">
        {announcement}
      </p>
    </div>
  );
}
