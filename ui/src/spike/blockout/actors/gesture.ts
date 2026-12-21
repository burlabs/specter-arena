// SPECTER-SPIKE-ONLY: T09 pointer gesture (FP-44). Tells a click from a drag by how far the pointer moved. Pure.
/** Proposed presentation choice, in CSS pixels. */
export const CLICK_MOVE_PX = 5;

export type Point = { x: number; y: number };

/** Nothing pans until the pointer has moved `threshold` px; after that every move pans and the release is a drag, not a click. */
export function createGesture(threshold: number = CLICK_MOVE_PX) {
  let start: Point | null = null;
  let last: Point | null = null;
  let dragging = false;
  return {
    down(at: Point): void {
      start = at;
      last = at;
      dragging = false;
    },
    /** The pan delta this move should apply, or null while still a possible click (or with no button down). */
    move(at: Point): Point | null {
      if (start === null || last === null) return null;
      if (!dragging && Math.hypot(at.x - start.x, at.y - start.y) < threshold) return null;
      const from = dragging ? last : start;
      dragging = true;
      last = at;
      return { x: at.x - from.x, y: at.y - from.y };
    },
    /** `click` when the pointer never left the threshold, `drag` when it did, null with no gesture in progress. */
    up(): 'click' | 'drag' | null {
      if (start === null) return null;
      const result = dragging ? 'drag' : 'click';
      start = null;
      last = null;
      dragging = false;
      return result;
    },
    cancel(): void {
      start = null;
      last = null;
      dragging = false;
    },
  };
}
