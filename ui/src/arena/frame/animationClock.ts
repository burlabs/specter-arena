/**
 * What a renderer reads to place an animation in time. Each source mode has its own clock; none reads a recorded timestamp as
 * "now", and none runs a timer: a renderer's one frame loop asks `nowMs()` each frame.
 */
export interface AnimationClock {
  readonly mode: 'live' | 'recap' | 'practice';
  /** The animation time of this frame. Never moves backwards in live and practice mode. */
  nowMs: () => number;
  /** Where an event that started at source time `startMs` sits on this clock. */
  atEvent: (startMs: number) => number;
}

/**
 * Live: monotonic elapsed time since the clock was anchored. An event's start time is a wall-clock time from the planner, mapped
 * onto the monotonic scale through the one pair of readings taken at the anchor, so a wall-clock jump never moves an animation.
 */
export function liveClock(wallAnchorMs: number, monotonicNow: () => number, monotonicAnchorMs: number = monotonicNow()): AnimationClock {
  let last = 0;
  return {
    mode: 'live',
    nowMs: () => (last = Math.max(last, monotonicNow() - monotonicAnchorMs)),
    atEvent: (startMs) => startMs - wallAnchorMs,
  };
}

/** Recap: the explicit playback cursor (FP-30). `playOfSource` is the timeline's own source-to-play mapping. */
export function recapClock(cursorMs: () => number, playOfSource: (sourceMs: number) => number): AnimationClock {
  return { mode: 'recap', nowMs: cursorMs, atEvent: playOfSource };
}

/** Practice: an isolated clock that starts at zero and shares nothing with the Arena's time. Event times are offsets from its own start. */
export function practiceClock(monotonicNow: () => number, monotonicStartMs: number = monotonicNow()): AnimationClock {
  let last = 0;
  return { mode: 'practice', nowMs: () => (last = Math.max(last, monotonicNow() - monotonicStartMs)), atEvent: (offsetMs) => offsetMs };
}
