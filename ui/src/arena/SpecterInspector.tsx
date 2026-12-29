import { useState } from 'react';
import type { RefObject } from 'react';
import type { RosterCollectorV1, RosterItemV1, TaskItemV1, XpSummaryV1 } from '../contracts/types';
import { ActivityPanel } from '../observatory/ActivityPanel';
import { AttemptsList, AttemptsStatus } from '../observatory/AttemptsList';
import { ConditionBadge } from '../observatory/ConditionBadge';
import { SourcePanel } from '../observatory/SourcePanel';
import { Time } from '../observatory/Time';
import { COVERAGE_STATE_WORDS } from '../observatory/copy';
import { botCondition } from '../observatory/model';
import { useAttempts } from '../observatory/useAttempts';
import { Button } from '../observatory/ui';
import { SpecterPortrait } from '../specters/SpecterPortrait';
import { taskTitle } from '../tasks/copy';
import { entryKindWords } from '../work/copy';
import { amountWords } from '../work/model';
import { useXpHistory } from '../work/useXpHistory';
import { AbilityRow } from './AbilityRow';
import { eligibilityModeOf } from './exchangePlanner';
import { Disclosure } from './Disclosure';
import { WarbandSection } from './WarbandSection';
import type { WarbandsView } from './warbands';
import { HandoffRow } from './HandoffRow';
import { asPortraitRecord } from './specterShape';
import type { ArenaSpecter } from './specterShape';
import { INSPECTOR, levelXpText } from './copy';
import { diagnosticSummary } from './diagnosticSummary';
import type { SceneModel, SceneSpecter } from './sceneModel';
import type { ArenaSelection } from './selection';

interface Props {
  specter: SceneSpecter;
  bot: RosterItemV1;
  record: ArenaSpecter | undefined;
  summary: XpSummaryV1 | undefined;
  headingRef: RefObject<HTMLHeadingElement>;
  list: SceneModel;
  collector: RosterCollectorV1;
  rosterRevision: number;
  items: ReadonlyMap<string, TaskItemV1>;
  warbands?: WarbandsView | null;
  onSelect: (selection: ArenaSelection) => void;
  onShowInRoster?: (bindingId: string) => void;
  onClose: () => void;
}

/** Tasks of this bot that are still open, from the arena's own snapshot. */
function openTasksOf(bindingId: string, items: ReadonlyMap<string, TaskItemV1>): TaskItemV1[] {
  return [...items.values()].filter((task) => task.bindingId === bindingId && task.state === 'open').sort((a, b) => b.startedAtMs - a.startedAtMs || (a.taskId < b.taskId ? -1 : 1));
}

/** Attempts, coverage and source share one attempts read. It starts when the first of the three is opened and is requested once. */
function AttemptSections({ bindingId, bot, collector, rosterRevision }: { bindingId: string; bot: RosterItemV1; collector: RosterCollectorV1; rosterRevision: number }) {
  const [wanted, setWanted] = useState(false);
  const attempts = useAttempts(wanted ? bindingId : null);
  const attemptsData = attempts.state.status === 'ready' ? attempts.state.data : null;
  const want = () => setWanted(true);

  return (
    <>
      <Disclosure title={INSPECTOR.attempts} onFirstOpen={want}>
        {attempts.state.status === 'ready' ? (
          <AttemptsList
            items={attempts.state.items}
            hasOlder={attempts.state.hasOlder}
            loadingOlder={attempts.state.loadingOlder}
            olderFailed={attempts.state.olderFailed}
            onLoadOlder={attempts.loadOlder}
          />
        ) : attempts.state.status === 'idle' ? null : (
          <AttemptsStatus state={attempts.state} onRetry={attempts.refresh} />
        )}
      </Disclosure>
      <Disclosure title={INSPECTOR.coverageActivity} onFirstOpen={want}>
        <p>{COVERAGE_STATE_WORDS[bot.coverage.state] ?? bot.coverage.state}</p>
        {attempts.state.status === 'ready' && <ActivityPanel activity={attempts.state.data.activity} />}
      </Disclosure>
      <Disclosure title={INSPECTOR.source} onFirstOpen={want}>
        <SourcePanel item={bot} collector={collector} rosterRevision={rosterRevision} attempts={attemptsData} />
      </Disclosure>
    </>
  );
}

function XpLedger({ bindingId }: { bindingId: string }) {
  const history = useXpHistory(bindingId);
  return (
    <>
      {history.status === 'ready' && history.entries.length === 0 && <p>{INSPECTOR.noXp}</p>}
      {history.entries.length > 0 && (
        <ul className="sa-arena-plain" aria-label={INSPECTOR.xpLedger}>
          {history.entries.map((entry) => (
            <li key={entry.entryId}>
              <span>{INSPECTOR.entryLine(entryKindWords(entry.kind), amountWords(entry.amount), entry.workTitle)}</span> <Time ms={entry.createdAtMs} />
            </li>
          ))}
        </ul>
      )}
      {history.olderFailed && <p role="alert">{INSPECTOR.olderFailed}</p>}
      {history.hasOlder && (
        <Button onClick={history.loadOlder} disabled={history.loadingOlder}>
          {history.loadingOlder ? INSPECTOR.loadingOlder : INSPECTOR.loadOlder}
        </Button>
      )}
    </>
  );
}

export function SpecterInspector({ specter, bot, record, summary, headingRef, list, collector, rosterRevision, items, warbands, onSelect, onShowInRoster, onClose }: Props) {
  const openWork = openTasksOf(specter.bindingId, items);
  const [current, ...others] = openWork;
  const selectTask = (task: TaskItemV1) => onSelect({ kind: 'work', workId: task.taskId });

  return (
    <div className="sa-arena-inspector__body">
      <div className="sa-arena-inspector__head">
        {record !== undefined && <SpecterPortrait specter={asPortraitRecord(record)} size="md" />}
        <div>
          <h2 ref={headingRef} tabIndex={-1}>
            {specter.displayName}
          </h2>
          {specter.specterName !== null && <p>{INSPECTOR.specterIs(specter.specterName)}</p>}
        </div>
      </div>
      <p className="sa-arena-inspector__state">
        <ConditionBadge view={botCondition(bot.condition)} />
        <span>{levelXpText(specter.xpReading, specter.level, specter.xpTotal, ' committed')}</span>
      </p>

      <section className="sa-arena-section" aria-label={INSPECTOR.currentTask}>
        <h3>{INSPECTOR.currentTask}</h3>
        {current === undefined ? (
          <p>{INSPECTOR.noOpenWork}</p>
        ) : (
          <Button variant="ghost" onClick={() => selectTask(current)}>
            {taskTitle(current)}
          </Button>
        )}
        {others.length > 0 && (
          <details className="sa-arena-disclosure">
            <summary>{INSPECTOR.moreTasks(others.length)}</summary>
            <ul className="sa-arena-plain" aria-label={INSPECTOR.openWork}>
              {openWork.map((item) => (
                <li key={item.taskId}>
                  <Button variant="ghost" onClick={() => selectTask(item)}>
                    {taskTitle(item)}
                  </Button>
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <WarbandSection bindingId={specter.bindingId} warbands={warbands} />
      <AbilityRow bindingId={specter.bindingId} level={specter.level} xpReading={specter.xpReading} mode={eligibilityModeOf(list) === 'recap' ? 'recap' : 'live'} heroId={specter.heroId} />
      {onShowInRoster !== undefined && (
        <div className="sa-actions">
          <Button onClick={() => onShowInRoster(specter.bindingId)}>{INSPECTOR.viewProfile}</Button>
        </div>
      )}

      <Disclosure title={INSPECTOR.aboutSpecter}>
        <p className="sa-help">{botCondition(bot.condition).reason}</p>
        {record !== undefined && (
          <figure className="sa-arena-fiction">
            <figcaption>{INSPECTOR.specterFiction}</figcaption>
            <p>{record.epithet}</p>
            <p>{record.personality}</p>
          </figure>
        )}
      </Disclosure>
      <AttemptSections bindingId={specter.bindingId} bot={bot} collector={collector} rosterRevision={rosterRevision} />
      <Disclosure title={INSPECTOR.xpLedger}>
        <XpLedger bindingId={specter.bindingId} />
      </Disclosure>
      <Disclosure title={INSPECTOR.diagnostics}>
        <HandoffRow buildSummary={() => diagnosticSummary({ selection: { kind: 'specter', bindingId: specter.bindingId }, model: list, bot, work: null, xp: summary ?? null })} />
      </Disclosure>
      <div className="sa-actions">
        <Button variant="ghost" onClick={onClose}>
          {INSPECTOR.close}
        </Button>
      </div>
    </div>
  );
}
