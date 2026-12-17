export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface BoxSize {
  width: number;
  height: number;
}

export type Corner = 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';

/** Where the overview tries to sit, best first. */
export const CORNER_ORDER: readonly Corner[] = ['bottom-right', 'bottom-left', 'top-right', 'top-left'];

/** Space kept between an overlay, the map frame's edge and any token. */
export const OVERLAY_GAP = 8;

const MINIMAP_MIN_WIDTH = 168;
const MINIMAP_MAX_WIDTH = 300;
const MINIMAP_FRAME_SHARE = 0.2;
const MINIMAP_CHROME = { width: 14, height: 56 } as const;

/** The size of the open overview for a map frame `frameWidth` wide: a fifth of the frame, between 168 and 300 px. */
export function minimapBox(frameWidth: number): BoxSize {
  const width = Math.round(Math.min(MINIMAP_MAX_WIDTH, Math.max(MINIMAP_MIN_WIDTH, frameWidth * MINIMAP_FRAME_SHARE)));
  return { width, height: Math.round(((width - MINIMAP_CHROME.width) * 941) / 1672 + MINIMAP_CHROME.height) };
}

/** The size of the overview's one button when the overview is closed. */
export const MINIMAP_CLOSED_BOX: BoxSize = { width: 132, height: 36 };

export function cornerRect(corner: Corner, frame: BoxSize, box: BoxSize): Rect {
  const x = corner.endsWith('left') ? OVERLAY_GAP : frame.width - box.width - OVERLAY_GAP;
  const y = corner.startsWith('top') ? OVERLAY_GAP : frame.height - box.height - OVERLAY_GAP;
  return { x, y, width: box.width, height: box.height };
}

export function overlaps(a: Rect, b: Rect, margin = OVERLAY_GAP): boolean {
  return a.x < b.x + b.width + margin && b.x < a.x + a.width + margin && a.y < b.y + b.height + margin && b.y < a.y + a.height + margin;
}

const overlapArea = (a: Rect, b: Rect): number => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));

export interface CornerChoice {
  corner: Corner;
  /** True when no corner is clear of every token: the caller must not draw anything bigger than a button there. */
  covered: boolean;
}

/**
 * The first corner where a `box` overlay stays clear of every obstacle, or, when none is, the corner that hides the
 * least. Corners are tried best first, so the choice is stable while nothing moves under it.
 */
export function chooseCorner(frame: BoxSize, box: BoxSize, obstacles: readonly Rect[]): CornerChoice {
  const scored = CORNER_ORDER.map((corner) => {
    const rect = cornerRect(corner, frame, box);
    return { corner, hit: obstacles.some((obstacle) => overlaps(rect, obstacle)), area: obstacles.reduce((sum, obstacle) => sum + overlapArea(rect, obstacle), 0) };
  });
  const clear = scored.find((entry) => !entry.hit);
  if (clear !== undefined) return { corner: clear.corner, covered: false };
  const least = scored.reduce((best, entry) => (entry.area < best.area ? entry : best));
  return { corner: least.corner, covered: true };
}
