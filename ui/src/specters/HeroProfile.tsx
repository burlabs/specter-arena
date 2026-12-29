import { useId, useMemo } from 'react';
import { resolveAbilities } from '../arena/abilityEligibility';
import type { XpReading } from '../arena/sceneModel';
import type { RosterItemV1, SpecterV4 } from '../contracts/types';
import { nameOf } from '../observatory/model';
import { XpMeter } from '../work/XpMeter';
import { XP } from '../work/copy';
import type { XpView } from '../work/useXp';
import { CrewAvatar } from './CrewAvatar';
import { PracticeControls } from './PracticeControls';
import { PracticeStage } from './PracticeStage';
import { SHOWCASE } from './copy';
import { usePracticeShowcase } from './usePracticeShowcase';

interface Props {
  bot: RosterItemV1;
  specter: SpecterV4;
  xp: XpView;
}

const xpReadingOf = (xp: XpView): XpReading => (xp.status === 'ready' ? 'ready' : xp.status === 'loading' ? 'loading' : 'failed');

function Level({ xp }: { xp: XpView }) {
  if (xp.status !== 'ready') return <p className="sa-hero-profile__level">{xp.status === 'loading' ? XP.loading : xp.failure === 'unsupported' ? XP.unsupported : XP.failed}</p>;
  const summary = xp.summary;
  return (
    <div className="sa-hero-profile__level">
      <p>
        <strong>{XP.levelWord(summary === null ? 1 : summary.level)}</strong> · {summary === null ? 0 : summary.totalXp} {XP.unit}
      </p>
      {summary !== null && <XpMeter summary={summary} />}
    </div>
  );
}

/**
 * The selected Bot's hero, large, with that Bot's own level, XP and ability bar. Keyed by the Bot, never by the hero: two Bots wearing
 * the same hero each get their own profile, level and unlocks. The practice target is not a task, and nothing here writes a task or XP.
 */
export function HeroProfile({ bot, specter, xp }: Props) {
  const nameId = useId();
  const level = xp.status === 'ready' ? (xp.summary?.level ?? 1) : 1;
  const reading = xpReadingOf(xp);
  const abilities = useMemo(() => resolveAbilities({ bindingId: bot.bindingId, level, xpReading: reading, mode: 'live', heroId: specter.heroId }), [bot.bindingId, level, reading, specter.heroId]);
  const showcase = usePracticeShowcase(specter.heroId, abilities);

  return (
    <section className="sa-hero-profile" aria-labelledby={nameId}>
      <PracticeStage showcase={showcase} heroId={specter.heroId} name={specter.displayName} />
      <div className="sa-hero-profile__copy">
        <h3 id={nameId}>{specter.displayName}</h3>
        <p className="sa-showcase__epithet">{specter.epithet}</p>
        <p className="sa-hero-profile__owner">{SHOWCASE.botPracticeLabel(nameOf(bot))}</p>
        <Level xp={xp} />
        <p>{specter.personality}</p>
        {showcase.ultimateName !== null && <p className="sa-help">{SHOWCASE.ultimateName(showcase.ultimateName)}</p>}
        <PracticeControls showcase={showcase} mode="bot" />
        <p className="sa-help">{SHOWCASE.botPracticeNote}</p>
        <CrewAvatar heroId={specter.heroId} heroName={specter.displayName} />
      </div>
    </section>
  );
}
