import type { CSSProperties } from 'react';
import { useSummonDelay } from './useSummonDelay';
import type { SummonSlot } from './summoning';

export const SUMMON_FRAMES_ANIMATION = 'sa-arena-summon-frames';

export interface SummoningEffectProps {
  slot: SummonSlot;
  /** Called once when the frame animation ends. */
  onEnd: (bindingId: string) => void;
}

/** The strip's frames at a Specter's feet. Decorative: it is hidden from assistive technology and never takes a pointer event. */
export function SummoningEffect({ slot, onEnd }: SummoningEffectProps) {
  const delay = useSummonDelay(slot) ?? 0;
  return (
    <span
      className="sa-hero__summon"
      aria-hidden="true"
      data-summon={slot.bindingId}
      style={{ '--sa-summon-delay': `${delay}ms` } as CSSProperties}
      onAnimationEnd={(event) => {
        if (event.animationName === SUMMON_FRAMES_ANIMATION) onEnd(slot.bindingId);
      }}
    />
  );
}
