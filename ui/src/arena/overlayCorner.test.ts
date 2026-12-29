import { describe, expect, it } from 'vitest';
import { CORNER_ORDER, MINIMAP_CLOSED_BOX, OVERLAY_GAP, chooseCorner, cornerRect, minimapBox, overlaps } from './overlayCorner';
import type { Rect } from './overlayCorner';

const frame = { width: 1000, height: 600 };
const box = { width: 200, height: 120 };

const covering = (corner: (typeof CORNER_ORDER)[number]): Rect => {
  const rect = cornerRect(corner, frame, box);
  return { x: rect.x + 10, y: rect.y + 10, width: 20, height: 20 };
};

describe('minimapBox', () => {
  it('is a fifth of the frame, between 168 and 300 px wide, and keeps the map aspect', () => {
    expect(minimapBox(400).width).toBe(168);
    expect(minimapBox(1000).width).toBe(200);
    expect(minimapBox(3000).width).toBe(300);
    const wide = minimapBox(1316);
    expect(wide.width).toBe(263);
    expect(wide.height).toBe(Math.round(((263 - 14) * 941) / 1672 + 56));
  });
});

describe('cornerRect', () => {
  it('sits OVERLAY_GAP from the two edges of each corner', () => {
    expect(cornerRect('top-left', frame, box)).toEqual({ x: OVERLAY_GAP, y: OVERLAY_GAP, width: 200, height: 120 });
    expect(cornerRect('bottom-right', frame, box)).toEqual({ x: 1000 - 200 - OVERLAY_GAP, y: 600 - 120 - OVERLAY_GAP, width: 200, height: 120 });
    expect(cornerRect('top-right', frame, box).x).toBe(1000 - 200 - OVERLAY_GAP);
    expect(cornerRect('bottom-left', frame, box).y).toBe(600 - 120 - OVERLAY_GAP);
  });
});

describe('overlaps', () => {
  it('counts a rectangle inside the margin as overlapping and one clear of it as not', () => {
    const a = { x: 0, y: 0, width: 10, height: 10 };
    expect(overlaps(a, { x: 5, y: 5, width: 10, height: 10 })).toBe(true);
    expect(overlaps(a, { x: 14, y: 0, width: 10, height: 10 })).toBe(true);
    expect(overlaps(a, { x: 19, y: 0, width: 10, height: 10 })).toBe(false);
    expect(overlaps(a, { x: 14, y: 0, width: 10, height: 10 }, 0)).toBe(false);
  });
});

describe('chooseCorner', () => {
  it('takes the bottom right when nothing is in the way', () => {
    expect(chooseCorner(frame, box, [])).toEqual({ corner: 'bottom-right', covered: false });
  });

  it('moves to the next corner in order for each corner that has a token under it', () => {
    expect(chooseCorner(frame, box, [covering('bottom-right')])).toEqual({ corner: 'bottom-left', covered: false });
    expect(chooseCorner(frame, box, [covering('bottom-right'), covering('bottom-left')])).toEqual({ corner: 'top-right', covered: false });
    expect(chooseCorner(frame, box, [covering('bottom-right'), covering('bottom-left'), covering('top-right')])).toEqual({ corner: 'top-left', covered: false });
  });

  it('reports covered, and the corner that hides least, when every corner has a token under it', () => {
    const small = { x: 0, y: 0, width: 5, height: 5 };
    const obstacles = [covering('bottom-right'), covering('bottom-left'), covering('top-right'), { ...covering('top-left'), ...small, x: cornerRect('top-left', frame, box).x + 195, y: cornerRect('top-left', frame, box).y + 100 }];
    const choice = chooseCorner(frame, box, obstacles);
    expect(choice.covered).toBe(true);
    expect(choice.corner).toBe('top-left');
  });

  it('never returns a rectangle that overlaps a token unless it reports covered', () => {
    for (let x = 0; x <= 1000; x += 125) {
      for (let y = 0; y <= 600; y += 100) {
        const token = { x, y, width: 90, height: 70 };
        for (const size of [box, MINIMAP_CLOSED_BOX]) {
          const choice = chooseCorner(frame, size, [token]);
          if (!choice.covered) expect(overlaps(cornerRect(choice.corner, frame, size), token)).toBe(false);
        }
      }
    }
  });
});
