import { AnimatedMinion } from '../arena/AnimatedMinion';
import { AnimatedSpecter } from '../arena/AnimatedSpecter';
import { UltimateLayer } from '../arena/UltimateLayer';
import { SHOWCASE } from './copy';
import { tokenInitials } from './model';
import type { PracticeShowcase } from './usePracticeShowcase';

interface Props {
  showcase: PracticeShowcase;
  heroId: string;
  /** The name the stage is labelled with for assistive technology. */
  name: string;
}

/** The large hero beside the practice target. It plays what `showcase.practice` plays and nothing else. */
export function PracticeStage({ showcase, heroId, name }: Props) {
  const { layout, motion, hit, counter } = showcase;
  return (
    <div ref={showcase.setStageElement} className="sa-showcase__stage" role="img" aria-label={SHOWCASE.stageLabel(name)} style={showcase.stageStyle}>
      <span className="sa-showcase__spot" style={{ left: layout.hero.left, top: layout.hero.top }}>
        <span className="sa-showcase__zoom" style={{ zoom: layout.zoom }}>
          <AnimatedSpecter heroId={heroId} animate={motion} initials={tokenInitials(name)} animation={showcase.heroAnimation} />
        </span>
      </span>
      <span className="sa-showcase__spot sa-showcase__target" style={{ left: layout.target.left, top: layout.target.top }}>
        <span className="sa-showcase__zoom sa-showcase__zoom--target" style={{ zoom: layout.zoom }}>
          <AnimatedMinion
            minionType="patchling"
            animation={hit !== undefined ? 'hit' : counter !== undefined ? 'attack' : 'idle'}
            animate={motion}
            spriteReady={showcase.patchlingReady}
            facing="left"
            requestId={hit?.exchangeId ?? counter?.exchangeId ?? 0}
            recoil={1}
            strong={hit?.strong ?? false}
            power={hit?.power ?? 'attack'}
            hitStartMs={hit?.impactMs}
            lunge={-1}
          />
        </span>
        <span className="sa-showcase__caption">{SHOWCASE.practiceTarget}</span>
      </span>
      {showcase.ultimateShot !== null && <UltimateLayer shots={[showcase.ultimateShot]} />}
    </div>
  );
}
