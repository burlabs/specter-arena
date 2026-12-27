import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import type { HeroAnimation } from '../arena/AnimatedSpecter';
import type { AbilityResolution } from '../arena/abilityEligibility';
import { RETRY_AFTER_MS, useUltimateAssets, warmUltimate } from '../arena/ultimateAssets';
import { ultimateNameOf } from '../arena/ultimateManifest';
import { PRACTICE_HERO, PRACTICE_TARGET, practiceAbilitiesOf, usePracticeExchange } from '../arena/usePracticeExchange';
import { useSceneAsset } from '../arena/useSceneAsset';
import { STAGE_DEFAULT_WIDTH, showcaseUltimateShot, stageLayout } from './showcaseStage';
import { useMotionAllowed } from './useMotionAllowed';

/**
 * Everything the practice stage and its controls share for one hero: the practice exchange, the measured stage, the Ultimate sheets
 * and the animation each actor plays. Presentation only; it reads no Bot's work and writes no task or XP.
 * `abilities` is the unbound showcase's by default; the Roster profile passes its own Bot's resolution.
 */
export function usePracticeShowcase(heroId: string | undefined, given?: AbilityResolution) {
  const motion = useMotionAllowed();
  const abilities = useMemo(() => given ?? practiceAbilitiesOf(heroId), [given, heroId]);
  const practice = usePracticeExchange(heroId, 'patchling', motion, abilities);
  const patchling = useSceneAsset('minion-patchling-sprite');
  // The stage mounts only once a hero is known, so it is observed through a callback ref, not a ref read on first mount.
  const [stageElement, setStageElement] = useState<HTMLDivElement | null>(null);
  const [stageWidth, setStageWidth] = useState(STAGE_DEFAULT_WIDTH);
  useLayoutEffect(() => {
    if (stageElement === null) return;
    // Measured before the first paint, so the hero and the target never show at the default width.
    const width = stageElement.getBoundingClientRect().width;
    if (width > 0) setStageWidth(width);
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width;
      if (width !== undefined && width > 0) setStageWidth(width);
    });
    observer.observe(stageElement);
    return () => observer.disconnect();
  }, [stageElement]);
  const layout = stageLayout(stageWidth);

  const ultimateAssets = useUltimateAssets();
  const heroFailed = heroId !== undefined && ultimateAssets.failed.has(heroId);
  useEffect(() => {
    if (heroId === undefined) return;
    warmUltimate(heroId);
    if (!heroFailed) return;
    const retry = window.setTimeout(() => warmUltimate(heroId), RETRY_AFTER_MS);
    return () => window.clearTimeout(retry);
  }, [heroId, heroFailed]);

  const strike = practice.snapshot.heroes.get(PRACTICE_HERO);
  const heroAnimation: HeroAnimation = strike !== undefined ? strike.kind : practice.snapshot.flinches.has(PRACTICE_HERO) ? 'flinch' : 'idle';
  const hit = practice.snapshot.enemies.get(PRACTICE_TARGET);
  const counter = practice.snapshot.counters.get(PRACTICE_TARGET);
  const playingUltimate = practice.snapshot.ultimates.get(PRACTICE_HERO);
  const ultimateShot = playingUltimate === undefined || heroId === undefined ? null : { ...showcaseUltimateShot(layout, stageWidth), key: `${PRACTICE_HERO}:${playingUltimate.exchangeId}`, heroId, startMs: playingUltimate.startMs, elapsedMs: playingUltimate.elapsedMs };
  const stageStyle = { height: `${layout.heightPx.toFixed(1)}px`, '--sa-sprite-patchling': patchling.status === 'ready' ? `url("${patchling.art.url}")` : undefined } as CSSProperties;

  return {
    motion,
    practice,
    abilities,
    patchlingReady: patchling.status === 'ready',
    setStageElement,
    layout,
    stageStyle,
    heroAnimation,
    hit,
    counter,
    ultimateShot,
    ultimateReady: heroId !== undefined && ultimateAssets.ready.has(heroId),
    heroFailed,
    ultimateName: heroId === undefined ? null : ultimateNameOf(heroId),
  };
}

export type PracticeShowcase = ReturnType<typeof usePracticeShowcase>;
