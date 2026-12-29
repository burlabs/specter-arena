import { useLayoutEffect, useState } from 'react';
import type { RefObject } from 'react';
import type { Rect } from './overlayCorner';

const PARTS = '[data-scene-node], [data-scene-node] .sa-token__label, [data-scene-node] .sa-token__meta, [data-scene-node] .sa-token__badge, [data-scene-node] .sa-token__xp';

const same = (a: readonly Rect[], b: readonly Rect[]): boolean =>
  a.length === b.length && a.every((rect, index) => rect.x === b[index]?.x && rect.y === b[index]?.y && rect.width === b[index]?.width && rect.height === b[index]?.height);

/**
 * The boxes of every token and its label inside `viewport`, in the viewport's own coordinates. The map overview chooses
 * its corner from these, so it never covers a token the user can see. Re-measured after each render whose inputs move a token.
 */
export function useTokenObstacles(viewport: RefObject<HTMLElement>, inputs: readonly unknown[]): readonly Rect[] {
  const [rects, setRects] = useState<readonly Rect[]>([]);
  useLayoutEffect(() => {
    const root = viewport.current;
    if (root === null) return;
    const origin = root.getBoundingClientRect();
    const next = [...root.querySelectorAll<HTMLElement>(PARTS)].flatMap((node) => {
      const box = node.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) return [];
      return [{ x: Math.round(box.left - origin.left), y: Math.round(box.top - origin.top), width: Math.round(box.width), height: Math.round(box.height) }];
    });
    setRects((previous) => (same(previous, next) ? previous : next));
  }, inputs);
  return rects;
}
