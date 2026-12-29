// SPECTER-SPIKE-ONLY: T09 visual motion (FP-44). Pure. It moves only the visual layer; the logical root belongs to the navigator.
import type { FrameSpecter, FrameTask } from '../../../arena/frame/sceneFrame.ts';

export type VisualPose = { lift: number; scaleX: number; scaleY: number };
export const REST_POSE: VisualPose = { lift: 0, scaleX: 1, scaleY: 1 };

/** Proposed presentation choices, as fractions of the sprite's edge. Subtle on purpose: the art is source-preserving until real rigs arrive. */
const BOB_LIFT = 0.025;
const BOB_SQUASH = 0.012;
const PULSE_MS = 600;
const PULSE_LIFT = 0.03;
const PULSE_SQUASH = 0.07;

const phase = (nowMs: number, periodMs: number): number => (((nowMs % periodMs) + periodMs) % periodMs) / periodMs;

/** Decorative only. `animate` false (reduced motion, hidden tab, pause) is the rest pose. */
export function visualPose(motion: FrameSpecter['motion'] | FrameTask['motion'], nowMs: number, idleMs: number, size: number, animate: boolean): VisualPose {
  if (!animate) return REST_POSE;
  const wave = Math.sin(2 * Math.PI * phase(nowMs, idleMs));
  const bob = { lift: size * BOB_LIFT * (0.5 + 0.5 * wave), scaleX: 1 + BOB_SQUASH * 0.5 * wave, scaleY: 1 - BOB_SQUASH * wave };
  if (motion === 'idle') return bob;
  const pulse = Math.sin(Math.PI * phase(nowMs, PULSE_MS));
  const struck = motion === 'flinch' || motion === 'hit';
  return { lift: struck ? 0 : size * PULSE_LIFT * pulse, scaleX: 1 + (struck ? 1 : -1) * PULSE_SQUASH * pulse, scaleY: 1 + (struck ? -1 : 1) * PULSE_SQUASH * pulse };
}
