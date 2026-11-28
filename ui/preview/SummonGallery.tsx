// SPECTER-FIXTURE-ONLY: preview scenario `?scenario=summon-gallery`; built into ui/preview-dist, never ui/dist.
import { useMemo } from 'react';
import { BattlefieldScene } from '../src/arena/BattlefieldScene';
import { SUMMON } from '../src/arena/summoning';
import type { SummonSlot } from '../src/arena/summoning';
import { useSummoningStrip } from '../src/arena/summoningStrip';
import { buildSceneModel } from '../src/arena/sceneModel';
import { useArenaStyle } from '../src/arena/useArenaStyle';
import { useInjectedStyle } from '../src/observatory/useInjectedStyle';
import { botOf, inputsOf, specterOf } from '../src/arena/testData';

const BOT_COUNT = 11;
const FROZEN = `
.specter-arena-root .sa-hero__summon,
.specter-arena-root .sa-is-summoning .sa-hero__img,
.specter-arena-root .sa-is-summoning .sa-token__label,
.specter-arena-root .sa-is-summoning .sa-token__badge { animation-play-state: paused !important; }
.specter-arena-root .sa-hero:not(.sa-is-summoning) .sa-hero__img { animation: none !important; }
`;

/**
 * 11 Specters, one per hero, each with a summon frozen at `frame` (0 to 15); `hero` limits the summon to one hero. Frozen means the
 * animation is paused part-way through, so a screenshot shows exactly that frame of the real strip drawn by the real component.
 */
export function SummonGallery({ frame, hero }: { frame: number; hero: string | null }) {
  useInjectedStyle();
  useArenaStyle();
  const strip = useSummoningStrip();
  const model = useMemo(() => {
    const bots = Array.from({ length: BOT_COUNT }, (_, index) => botOf(index + 1, { displayName: `Bot ${index + 1}` }));
    return buildSceneModel(inputsOf({ roster: bots, specters: bots.map((bot, index) => specterOf(bot, `Wisp${index + 1}`)) }));
  }, []);
  const slots = useMemo(() => {
    const startMs = Date.now() - (frame * SUMMON.frameMs + SUMMON.frameMs / 2);
    const entries = model.specters.filter((specter) => hero === null || specter.heroId === hero).map((specter): [string, SummonSlot] => [specter.bindingId, { bindingId: specter.bindingId, startMs, endMs: startMs + SUMMON.durationMs }]);
    return new Map(entries);
  }, [model, frame, hero]);
  return (
    <div className="specter-arena-root" role="region" aria-label="Summon gallery" style={{ height: '100vh' }}>
      <style>{FROZEN}</style>
      <BattlefieldScene
        model={model}
        selection={null}
        onSelect={() => undefined}
        motion={{ animate: true, paused: false, togglePause: () => undefined }}
        cues={[]}
        celebrating={new Set()}
        onCueComplete={() => undefined}
        summons={{ stripUrl: strip.url, slots, onEnd: () => undefined }}
      />
    </div>
  );
}
