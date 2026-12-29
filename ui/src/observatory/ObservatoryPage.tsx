import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { RosterItemV1 } from '../contracts/types';
import { BotDetail } from './BotDetail';
import { OperationalLegend } from './OperationalLegend';
import { OperationalNotes } from './OperationalNotes';
import { RosterKpis } from './RosterKpis';
import { RosterList } from './RosterList';
import { Tabs } from './Tabs';
import { Time } from './Time';
import { FAILURE_COPY } from './copy';
import { botCondition, isOpen, matchesQuery, nameOf } from './model';
import { useAttempts } from './useAttempts';
import { useInjectedStyle } from './useInjectedStyle';
import { useRoster } from './useRoster';
import type { RosterData } from './useRoster';
import { useWatched } from './watched';
import { AssignDialog } from '../specters/AssignDialog';
import { SpectersView } from '../specters/SpectersView';
import { SHOWCASE } from '../specters/copy';
import { useAssignFlow } from '../specters/useAssignFlow';
import { useHeroes } from '../specters/useHeroes';
import { useSpecterStyle } from '../specters/useSpecterStyle';
import { useSpecters } from '../specters/useSpecters';
import { DataView } from '../lifecycle/DataView';
import { useDataStyle } from '../lifecycle/useDataStyle';
import { ArenaView } from '../arena/ArenaView';
import { useArenaMemory } from '../arena/useArenaMemory';
import { useArenaStyle } from '../arena/useArenaStyle';
import { KEPT } from '../tracking/copy';
import { TrackingPanel } from '../tracking/TrackingPanel';
import { useTracking } from '../tracking/useTracking';
import { useWorkStyle } from '../work/useWorkStyle';
import { useXp, xpViewOf } from '../work/useXp';
import { Button, EmptyState, ErrorState, Icon, Panel } from './ui';

type ViewName = 'watched' | 'all';

const VIEWS: ReadonlyArray<{ name: ViewName; label: string }> = [
  { name: 'watched', label: 'Watched' },
  { name: 'all', label: 'All bots' },
];

type SectionName = 'arena' | 'roster' | 'data';

/** The Roster shows the bots, or the approved Specter designs (which are not bots). */
type RosterView = 'bots' | 'designs';

const SECTIONS: ReadonlyArray<{ name: SectionName; label: string }> = [
  { name: 'arena', label: 'Arena' },
  { name: 'roster', label: 'Roster' },
  { name: 'data', label: 'Data' },
];

const NO_BOTS: readonly RosterItemV1[] = [];

function initialView(data: RosterData | null, watched: ReadonlySet<string>): ViewName | null {
  if (data === null) return null;
  const onRoster = data.complete ? [...watched].some((id) => data.items.some((item) => item.bindingId === id)) : watched.size > 0;
  return onRoster ? 'watched' : 'all';
}

const isTypingTarget = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName));

export function ObservatoryPage() {
  useInjectedStyle();
  useSpecterStyle();
  useWorkStyle();
  useArenaStyle();
  useDataStyle();
  const { state, refresh } = useRoster();
  const specters = useSpecters();
  const heroes = useHeroes();
  const xp = useXp();
  const arenaMemory = useArenaMemory();
  const data = state.data;
  const tracking = useTracking((bindingId, tracked) => {
    refresh();
    if (tracked) {
      setQuery('');
      setLatchedView('all');
      setFocusId(bindingId);
    } else if (bindingId === selectedId) searchRef.current?.focus();
  });
  const trackingItems = tracking.items;
  const rosterIds = useMemo(
    // An untracked bot keeps its place in Watched, so nothing is pruned before the tracking list is known.
    () => (data === null ? null : { ids: new Set([...data.items, ...(trackingItems ?? [])].map((item) => item.bindingId)), complete: data.complete && trackingItems !== null }),
    [data, trackingItems],
  );
  const { watched, toggle, clear, persistFailed, full } = useWatched(rosterIds);
  const assignFlow = useAssignFlow({ ready: data?.complete === true && specters.status === 'ready', bots: data?.items ?? NO_BOTS, unassigned: specters.unassigned });
  const unassignedIds = useMemo(() => new Set(assignFlow.pending), [assignFlow.pending]);
  const [latchedView, setLatchedView] = useState<ViewName | null>(null);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [legendOpen, setLegendOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const decidedView = latchedView ?? initialView(data, watched);
  const view = decidedView ?? 'all';
  useEffect(() => {
    if (latchedView === null && decidedView !== null) setLatchedView(decidedView);
  }, [latchedView, decidedView]);

  const tabsId = useId();
  const panelId = `${tabsId}-panel`;
  const tabId = (name: ViewName) => `${tabsId}-tab-${name}`;
  const [section, setSection] = useState<SectionName>('arena');
  const [rosterView, setRosterView] = useState<RosterView>('bots');
  const browseRef = useRef<HTMLButtonElement>(null);
  const designsHeadingRef = useRef<HTMLHeadingElement>(null);
  const [designsFocus, setDesignsFocus] = useState<'designs' | 'browse' | null>(null);
  const showDesigns = () => {
    setSection('roster');
    setRosterView('designs');
    setDesignsFocus('designs');
  };
  const showBots = () => {
    setRosterView('bots');
    setDesignsFocus('browse');
  };
  useEffect(() => {
    if (designsFocus === null) return;
    const target = designsFocus === 'designs' ? designsHeadingRef.current : browseRef.current;
    if (target === null) return;
    target.focus();
    setDesignsFocus(null);
  }, [designsFocus, specters.status, heroes.items]);
  const [modesHost, setModesHost] = useState<HTMLElement | null>(null);
  const sectionsId = useId();
  const sectionPanelId = `${sectionsId}-panel`;
  const sectionTabId = (name: SectionName) => `${sectionsId}-tab-${name}`;

  const [departed, setDeparted] = useState(false);
  useEffect(() => {
    if (selectedId === null || data === null || !data.complete) return;
    if (data.items.some((item) => item.bindingId === selectedId)) return;
    setSelectedId(null);
    setDeparted(true);
  }, [data, selectedId]);
  const select = (bindingId: string) => {
    setDeparted(false);
    setSelectedId(bindingId);
  };

  const [focusId, setFocusId] = useState<string | null>(null);
  /** Opens the Roster with this bot selected and focused, whatever the search or the view hid. */
  const showInRoster = (bindingId: string) => {
    setQuery('');
    if (view === 'watched' && !watched.has(bindingId)) setLatchedView('all');
    select(bindingId);
    setSection('roster');
    setRosterView('bots');
    setFocusId(bindingId);
  };
  useEffect(() => {
    if (focusId === null || section !== 'roster') return;
    const target = [...document.querySelectorAll<HTMLElement>('.sa-roster [data-binding-id]')].find((element) => element.dataset.bindingId === focusId);
    if (target === undefined) return;
    target.focus();
    setFocusId(null);
  }, [focusId, section, data, query, latchedView]);

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || isTypingTarget(event.target)) return;
      if (section !== 'roster' || rosterView !== 'bots' || searchRef.current === null) return;
      event.preventDefault();
      searchRef.current.focus();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [section, rosterView]);

  const items = data?.items ?? [];
  const inView = useMemo(() => (view === 'watched' ? items.filter((item) => watched.has(item.bindingId)) : items), [view, items, watched]);
  const visible = useMemo(() => inView.filter((item) => matchesQuery(item, query)), [inView, query]);
  const selected: RosterItemV1 | undefined = items.find((item) => item.bindingId === selectedId);
  const selectedCondition = selected === undefined ? null : botCondition(selected.condition);
  const attempts = useAttempts(selected?.bindingId ?? null);
  const openAttempts = attempts.state.status === 'ready' ? attempts.state.items.filter(isOpen).length : null;

  if (state.status === 'loading') {
    return (
      <div className="specter-arena-root" role="region" aria-label="Specters of the Abyss">
        <h1>Specters of the Abyss</h1>
        <p role="status">Loading bots…</p>
      </div>
    );
  }

  if (state.status === 'failed') {
    const copy = FAILURE_COPY[state.failure];
    return (
      <div className="specter-arena-root" role="region" aria-label="Specters of the Abyss">
        <h1>Specters of the Abyss</h1>
        <ErrorState title={copy.title} body={copy.body} onRetry={refresh} />
      </div>
    );
  }

  const roster = state.data;
  const failure = state.failure === null ? null : FAILURE_COPY[state.failure];

  const list = (() => {
    if (items.length === 0) {
      // Every bot is untracked: the panel above lists them.
      if (trackingItems?.length) return null;
      return <EmptyState title="No bots are on the roster yet" body="The collector has not seen any Kiro Crew bots. Create or open a bot in Crew, then refresh." />;
    }
    if (visible.length === 0 && query.trim() !== '' && inView.length > 0) {
      return <EmptyState title="No bots match" body="No bot name contains that search." action={<Button onClick={() => setQuery('')}>Clear search</Button>} />;
    }
    if (inView.length === 0) {
      return (
        <EmptyState
          title="No bots watched yet"
          body="Use Watch on a bot to keep it in this list."
          action={<Button onClick={() => setLatchedView('all')}>Show all bots</Button>}
        />
      );
    }
    return (
      <RosterList
        items={visible}
        selectedId={selectedId}
        watched={watched}
        watchListFull={full}
        specters={specters.byBinding}
        unassigned={unassignedIds}
        onAssign={assignFlow.open}
        onSelect={select}
        onToggleWatch={toggle}
      />
    );
  })();

  return (
    <div className="specter-arena-root" role="region" aria-label="Specters of the Abyss">
      <div className="sa-page">
        <header className="sa-header">
          <div className="sa-header__top">
            <h1>Specters of the Abyss</h1>
            {section === 'arena' && <div className="sa-header__modes" ref={setModesHost} />}
            <div className="sa-header__actions">
              <span>
                Updated <Time ms={roster.fetchedAtMs} />
              </span>
              <Button onClick={refresh}>Refresh</Button>
            </div>
          </div>
          {section !== 'arena' && (
            <OperationalNotes collector={roster.collector} notes={roster.notes} truncated={roster.truncated} itemCount={items.length} persistFailed={persistFailed} />
          )}
          {failure !== null && (
            <div className="sa-banner" role="alert">
              <span>
                Showing data from <Time ms={roster.fetchedAtMs} />. {failure.title}.
              </span>
              <Button onClick={refresh}>Retry</Button>
            </div>
          )}
          {section !== 'arena' && <OperationalLegend open={legendOpen} onToggle={() => setLegendOpen((open) => !open)} />}
        </header>

        <Tabs label="Sections" tabs={SECTIONS} value={section} panelId={sectionPanelId} tabId={sectionTabId} onChange={setSection} />
        <div role="tabpanel" id={sectionPanelId} aria-labelledby={sectionTabId(section)}>
          {section === 'roster' && rosterView === 'designs' && (
            <>
              <div className="sa-roster-views">
                <Button variant="ghost" onClick={showBots}>
                  {SHOWCASE.back}
                </Button>
              </div>
              <SpectersView bots={items} specters={specters} heroes={heroes} pendingCount={assignFlow.pending.length} onAssign={() => assignFlow.open()} onShowInRoster={showInRoster} headingRef={designsHeadingRef} />
            </>
          )}
          <div hidden={section !== 'roster' || rosterView !== 'bots'}>
            <div className="sa-roster-views">
              <Button ref={browseRef} onClick={showDesigns}>
                {SHOWCASE.browse}
              </Button>
            </div>
            <TrackingPanel {...tracking} />
            <RosterKpis items={items} />
            <div className="sa-layout">
              <Panel label="Roster">
                <div className="sa-toolbar">
                  <Tabs label="Which bots to show" tabs={VIEWS} value={view} panelId={panelId} tabId={tabId} onChange={setLatchedView} />
                  <label className="sa-search">
                    <Icon name="search" />
                    <span className="sa-visually-hidden">Search bots by name</span>
                    <input
                      ref={searchRef}
                      type="search"
                      value={query}
                      placeholder="Search bots by name"
                      onChange={(event) => setQuery(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Escape' && query !== '') setQuery('');
                      }}
                    />
                  </label>
                  {view === 'watched' && watched.size > 0 && (
                    <Button variant="ghost" onClick={() => { clear(); setLatchedView('all'); }}>
                      Unwatch all
                    </Button>
                  )}
                </div>
                <div role="tabpanel" id={panelId} aria-labelledby={tabId(view)}>
                  <p className="sa-result-count">{`${visible.length} of ${items.length} bots`}</p>
                  {list}
                </div>
              </Panel>

              <Panel label="Bot detail">
                {selected !== undefined ? (
                  <BotDetail
                    key={selected.bindingId}
                    item={selected}
                    collector={roster.collector}
                    rosterRevision={roster.rosterRevision}
                    attempts={attempts.state}
                    xp={xpViewOf(xp, selected.bindingId)}
                    specter={specters.byBinding.get(selected.bindingId) ?? null}
                    specters={specters}
                    onAssign={unassignedIds.has(selected.bindingId) ? () => assignFlow.open(selected.bindingId) : undefined}
                    onLoadOlder={attempts.loadOlder}
                    onRetry={attempts.refresh}
                  />
                ) : departed || selectedId !== null ? (
                  <p role="status">This bot is no longer on the roster.</p>
                ) : (
                  <p>Select a bot to see its condition and why.</p>
                )}
                {selected !== undefined && trackingItems && (
                  <>
                    <Button onClick={() => tracking.change(selected.bindingId, false)}>Untrack</Button>
                    <p className="sa-help">{KEPT}</p>
                  </>
                )}
              </Panel>
            </div>
          </div>
          {section === 'data' && <DataView />}
          {section === 'arena' && (
            <ArenaView
              modesHost={modesHost}
              bots={items}
              complete={roster.complete}
              collector={roster.collector}
              rosterRevision={roster.rosterRevision}
              specters={specters.byBinding}
              specterStatus={specters.status}
              xp={xp.byBinding}
              xpStatus={xp.status}
              xpTruncated={xp.truncated === true}
              unassigned={unassignedIds}
              onAssign={assignFlow.open}
              onShowInRoster={showInRoster}
              memory={arenaMemory}
              operational={{ notes: roster.notes, rosterTruncated: roster.truncated, itemCount: items.length, persistFailed }}
            />
          )}
        </div>
        {assignFlow.queue !== null && <AssignDialog bots={items} queue={assignFlow.queue} specters={specters} heroes={heroes} onClose={assignFlow.close} />}
        <p className="sa-visually-hidden" role="status" aria-live="polite">
          {selected !== undefined && selectedCondition !== null
            ? `Showing ${nameOf(selected)}: ${selectedCondition.label}${openAttempts === null ? '' : `, ${openAttempts} open ${openAttempts === 1 ? 'attempt' : 'attempts'}`}`
            : ''}
        </p>
      </div>
    </div>
  );
}
