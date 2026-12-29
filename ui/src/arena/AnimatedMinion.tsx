import { useEffect, useRef } from 'react';
import type { CSSProperties } from 'react';
import type { Power } from './exchangePlanner';
import { MINION_COUNTER } from './heroCombat';
import { EnemyObjectiveSvg, EnemyTaskSvg } from './SceneSvgs';

export type MinionType = 'patchling' | 'patchbrute';
export type MinionAnimation = 'idle' | 'engaged' | 'hit' | 'attack' | 'defeat';

export const MINION_DURATIONS_MS: Readonly<Record<MinionType, Record<MinionAnimation, number>>> = {
  patchling: { idle: 1_650, engaged: 1_100, hit: 320, attack: MINION_COUNTER.patchling.attack, defeat: 650 },
  patchbrute: { idle: 2_200, engaged: 1_400, hit: 420, attack: MINION_COUNTER.patchbrute.attack, defeat: 900 },
};

export interface AnimatedMinionProps {
  minionType: MinionType;
  animation: MinionAnimation;
  /** False when motion is reduced, the page is hidden or the user paused: no loop and no timer run. */
  animate: boolean;
  /** False while the sprite is loading or failed; the drawing fallback shows instead. */
  spriteReady: boolean;
  defeated?: boolean;
  requestId?: number;
  /** Which way a `hit` pushes the minion on screen: 1 to the right, -1 to the left, away from whoever hit it. */
  recoil?: -1 | 1;
  /** A milestone recoil: the same motion, larger. It is never a health reading. */
  strong?: boolean;
  /** What hit the minion. An Ultimate recoils harder and flashes larger than an attack or a milestone cast; the hit lasts as long. */
  power?: Power;
  /** When the hit began on the planner clock (`Date.now()`). A hit committed late starts its animation this far in, so the recoil stays on the clock of the effect that caused it. */
  hitStartMs?: number;
  /** Which way an `attack` lunges on screen: 1 to the right, -1 to the left, toward the hero it strikes. */
  lunge?: -1 | 1;
  onAnimationComplete?: (requestId: number) => void;
}

/** The recoil magnitude: an attack 1, a milestone cast 1.8, an Ultimate 2.6. */
export const recoilMagnitude = (strong: boolean, power: Power): number => (power === 'ultimate' ? 2.6 : strong ? 1.8 : 1);

function HitEffect({ minionType, power }: { minionType: MinionType; power: Power }) {
  return (
    <span className={`sa-minion-impact sa-minion-impact--${minionType}${power === 'ultimate' ? ' sa-minion-impact--ultimate' : ''}`} aria-hidden="true">
      <i className="sa-minion-impact__flash" />
      <i className="sa-minion-impact__chip sa-minion-impact__chip--one" />
      <i className="sa-minion-impact__chip sa-minion-impact__chip--two" />
    </span>
  );
}

function DefeatEffect({ minionType }: { minionType: MinionType }) {
  return (
    <span className={`sa-minion-collapse sa-minion-collapse--${minionType}`} aria-hidden="true">
      <i className="sa-minion-collapse__dust" />
      <i className="sa-minion-collapse__mote sa-minion-collapse__mote--one" />
      <i className="sa-minion-collapse__mote sa-minion-collapse__mote--two" />
    </span>
  );
}

/**
 * A minion always faces right, as every Specter does: they are one team, so it is never mirrored.
 * Decorative only: the animation says nothing about progress, health or acceptance. A one-shot (hit, attack, defeat)
 * reports completion once, by timer when animated and at once when static.
 */
export function AnimatedMinion({ minionType, animation, animate, spriteReady, defeated = false, requestId = 0, recoil = 1, strong = false, power = 'attack', hitStartMs, lunge = 1, onAnimationComplete }: AnimatedMinionProps) {
  const completion = useRef(onAnimationComplete);
  completion.current = onAnimationComplete;
  const oneShot = animation === 'hit' || animation === 'attack' || animation === 'defeat';

  // Fixed when this hit first renders, so a re-render never moves a running animation.
  const start = useRef({ key: '', lateMs: 0 });
  const key = `${animation}:${requestId}`;
  if (start.current.key !== key) {
    const late = animation === 'hit' && hitStartMs !== undefined ? Date.now() - hitStartMs : 0;
    start.current = { key, lateMs: Math.min(Math.max(0, late), MINION_DURATIONS_MS[minionType].hit) };
  }
  const lateMs = start.current.lateMs;

  useEffect(() => {
    if (!oneShot) return;
    if (!animate) {
      completion.current?.(requestId);
      return;
    }
    const timer = window.setTimeout(() => completion.current?.(requestId), MINION_DURATIONS_MS[minionType][animation] - (animation === 'hit' ? lateMs : 0));
    return () => window.clearTimeout(timer);
  }, [oneShot, animate, animation, minionType, requestId, lateMs]);

  const classes = ['sa-minion', `sa-minion--${minionType}`, `sa-is-${animation}`, animate ? 'sa-is-animated' : 'sa-is-static'];
  if (defeated) classes.push('sa-is-defeated');
  if (animation === 'hit' && strong) classes.push('sa-is-strong');
  const style =
    animation === 'hit' ? ({ '--sa-recoil': recoil, '--sa-recoil-mag': recoilMagnitude(strong, power), '--sa-hit-late': `${-lateMs}ms` } as CSSProperties) : animation === 'attack' ? ({ '--sa-lunge': lunge } as CSSProperties) : undefined;
  return (
    <span key={`${animation}:${requestId}`} className={classes.join(' ')} style={style} data-minion={minionType} aria-hidden="true">
      {spriteReady ? <span className="sa-minion__art" /> : minionType === 'patchbrute' ? <EnemyObjectiveSvg title="" decorative className="sa-minion__fallback" /> : <EnemyTaskSvg title="" decorative className="sa-minion__fallback" />}
      {animation === 'hit' && <HitEffect minionType={minionType} power={power} />}
      {animation === 'defeat' && <DefeatEffect minionType={minionType} />}
    </span>
  );
}
