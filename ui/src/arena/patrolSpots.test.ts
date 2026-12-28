import { describe, expect, it } from 'vitest';
import { laneSlots } from './laneSlots';
import { ARENA_INTRINSIC, ARENA_LAYOUT } from './mapLayout';
import { heroSizePx } from './minionSize';

const MARK_PX = 44;
const spots = ARENA_LAYOUT.patrolSpots;
const name = ({ x, y }: { x: number; y: number }) => `${x},${y}`;
/** The map in CSS px on a phone, a small and a large desktop. */
const STAGES = [350, 1010, 1170].map((width) => ({ width, height: (width * ARENA_INTRINSIC.height) / ARENA_INTRINSIC.width }));

/** Distance in art px from a point to the nearest lane. */
function laneDistance(spot: { x: number; y: number }): number {
  const { width, height } = ARENA_INTRINSIC;
  let least = Infinity;
  for (const { points } of ARENA_LAYOUT.paths) {
    for (let i = 1; i < points.length; i += 1) {
      const a = points[i - 1]!;
      const b = points[i]!;
      const dx = (b.x - a.x) * width;
      const dy = (b.y - a.y) * height;
      const px = (spot.x - a.x) * width;
      const py = (spot.y - a.y) * height;
      const t = Math.min(1, Math.max(0, (px * dx + py * dy) / (dx * dx + dy * dy)));
      least = Math.min(least, Math.hypot(px - t * dx, py - t * dy));
    }
  }
  return least;
}

describe('patrol spots (FP-67-AC12, FP-67-AC18)', () => {
  it('stand at least 110 art px from every lane, so no name plate lies on a lane', () => {
    expect(spots.filter((spot) => laneDistance(spot) < 110).map((spot) => `${name(spot)}: ${Math.round(laneDistance(spot))}`)).toEqual([]);
  });

  it.each(STAGES)('keep their middle clear of a Specter on any slot, and stay whole on the map, at $width px', ({ width, height }) => {
    const half = heroSizePx(width, height) / 2;
    const covered = spots.filter((spot) =>
      laneSlots().some(({ point }) => {
        const down = (spot.y - point.y) * height;
        return Math.abs(point.x - spot.x) * width < half && down > -1.6 * half && down < 0.4 * half;
      }),
    );
    expect(covered.map(name)).toEqual([]);
    const cut = spots.filter((spot) => Math.min(spot.x * width, (1 - spot.x) * width, spot.y * height, (1 - spot.y) * height) < MARK_PX / 2);
    expect(cut.map(name)).toEqual([]);
  });

  it.each(STAGES)('never touch each other at $width px', ({ width, height }) => {
    const touching = spots.flatMap((a, i) =>
      spots
        .slice(i + 1)
        .filter((b) => Math.abs(a.x - b.x) * width < MARK_PX && Math.abs(a.y - b.y) * height < MARK_PX)
        .map((b) => `${name(a)} and ${name(b)}`),
    );
    expect(touching).toEqual([]);
  });
});
