import { useEffect, useId, useState } from 'react';
import type { Ref } from 'react';
import type { RosterItemV1 } from '../contracts/types';
import { nameOf } from '../observatory/model';
import { Button, EmptyState, ErrorState, Panel } from '../observatory/ui';
import { CrewAvatar } from './CrewAvatar';
import { HeroChoice } from './HeroChoice';
import { PracticeControls } from './PracticeControls';
import { PracticeStage } from './PracticeStage';
import { LOADING_SPECTERS, SHOWCASE, UNSUPPORTED_BACKEND, errorWords } from './copy';
import type { HeroesState } from './useHeroes';
import { usePracticeShowcase } from './usePracticeShowcase';
import type { SpectersState } from './useSpecters';

interface Props {
  bots: readonly RosterItemV1[];
  specters: SpectersState;
  heroes: HeroesState;
  /** Roster bots with no hero yet; the button that reopens the walkthrough shows only when this is above zero. */
  pendingCount: number;
  onAssign: () => void;
  /** Opens the Roster tab with this bot selected. */
  onShowInRoster: (bindingId: string) => void;
  /** Focused when the view opens. */
  headingRef?: Ref<HTMLHeadingElement>;
}

/** The Roster's Specter designs view: the 11 approved designs, the chosen one large in a practice preview, and the bots that wear it. A design is not a bot; nothing here reads a bot's work or level. */
export function SpectersView({ bots, specters, heroes, pendingCount, onAssign, onShowInRoster, headingRef }: Props) {
  const holdersId = useId();
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [holdersOpen, setHoldersOpen] = useState(false);

  const items = heroes.items;
  // The hero the first bot in roster order holds, else the first hero (Q8).
  const firstHeld = bots.map((bot) => specters.byBinding.get(bot.bindingId)?.heroId).find((id) => id !== undefined);
  const hero = items?.find((entry) => entry.heroId === (pickedId ?? firstHeld)) ?? items?.[0];
  const heroId = hero?.heroId;
  const showcase = usePracticeShowcase(heroId);

  useEffect(() => {
    setHoldersOpen(false);
  }, [heroId]);

  if (specters.status === 'loading') {
    return (
      <Panel label={SHOWCASE.label}>
        <p role="status">{LOADING_SPECTERS}</p>
      </Panel>
    );
  }
  if (specters.status === 'failed') {
    return (
      <Panel label={SHOWCASE.label}>
        {specters.failure === 'unsupported' ? (
          <EmptyState title="Specters are not supported here" body={UNSUPPORTED_BACKEND} />
        ) : (
          <ErrorState title="Could not load Specters" body={errorWords(specters.failure === 'offline' ? 'offline' : 'store_unavailable')} onRetry={specters.refresh} />
        )}
      </Panel>
    );
  }

  const holders = bots.flatMap((bot) => {
    const specter = specters.byBinding.get(bot.bindingId);
    return specter !== undefined && specter.heroId === heroId ? [{ bot, specter }] : [];
  });

  return (
    <Panel label={SHOWCASE.label}>
      <div className="sa-showcase">
        <header className="sa-showcase__head">
          <div>
            <h2 ref={headingRef} tabIndex={-1}>
              {SHOWCASE.heading}
            </h2>
            <p className="sa-help">{SHOWCASE.intro}</p>
          </div>
          {pendingCount > 0 && <Button onClick={onAssign}>{SHOWCASE.assignButton(pendingCount)}</Button>}
        </header>

        {items === null ? (
          heroes.status === 'loading' ? (
            <p className="sa-help" role="status">
              {SHOWCASE.heroesLoading}
            </p>
          ) : (
            <p className="sa-collection-note" role="alert">
              <span>{heroes.failure === 'unsupported' ? SHOWCASE.heroesUnsupported : SHOWCASE.heroesFailed}</span>
              {heroes.failure !== 'unsupported' && (
                <Button variant="ghost" onClick={heroes.refresh}>
                  {SHOWCASE.retry}
                </Button>
              )}
            </p>
          )
        ) : (
          <HeroChoice name={`${holdersId}-heroes`} label="Heroes" heroes={items} value={heroId ?? null} onChange={setPickedId} size={96} />
        )}

        {hero !== undefined && (
          <div className="sa-showcase__main">
            <PracticeStage showcase={showcase} heroId={hero.heroId} name={hero.name} />
            <div className="sa-showcase__copy">
              <h3>{hero.name}</h3>
              <p className="sa-showcase__epithet">{hero.epithet}</p>
              <p>{hero.personality}</p>
              {showcase.ultimateName !== null && <p className="sa-help">{SHOWCASE.ultimateName(showcase.ultimateName)}</p>}
              <PracticeControls showcase={showcase} mode="preview" />
              <p className="sa-showcase__preview-only">
                <strong>{SHOWCASE.previewOnly}</strong> <span className="sa-help">{SHOWCASE.previewOnlyNote}</span>
              </p>
              <p className="sa-help">{SHOWCASE.exaltedPending}</p>
              <p className="sa-help">{SHOWCASE.previewNote}</p>

              <CrewAvatar heroId={hero.heroId} heroName={hero.name} />

              <Button aria-expanded={holdersOpen} aria-controls={holdersId} onClick={() => setHoldersOpen((open) => !open)}>
                {SHOWCASE.holders(holders.length)}
              </Button>
              <div id={holdersId} className="sa-showcase__holders" hidden={!holdersOpen}>
                {holders.length === 0 ? (
                  <p className="sa-help">{SHOWCASE.noHolders(hero.name)}</p>
                ) : (
                  <ul>
                    {holders.map(({ bot, specter }) => (
                      <li key={bot.bindingId}>
                        <button type="button" className="sa-showcase__holder" onClick={() => onShowInRoster(bot.bindingId)}>
                          <strong>{nameOf(bot)}</strong> <span>{specter.displayName}</span>{' '}
                          <span className="sa-visually-hidden">{SHOWCASE.showInRoster}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </Panel>
  );
}
