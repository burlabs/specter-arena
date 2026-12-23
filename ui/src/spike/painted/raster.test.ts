// SPECTER-SPIKE-ONLY
import { describe, expect, it } from 'vitest';
import { closeMask, columnRuns, components, dilate, distanceTo, erode, rasterPolygon, removeSmall } from './raster.ts';

const grid = (mask: Uint8Array, w: number, h: number): string[] =>
  Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => (mask[y * w + x] ? '#' : '.')).join(''));

describe('rasterPolygon', () => {
  it('fills a square even-odd at pixel centres', () => {
    const mask = rasterPolygon(
      [
        [1, 1],
        [4, 1],
        [4, 4],
        [1, 4],
      ],
      6,
      6,
    );
    expect(grid(mask, 6, 6)).toEqual(['......', '.###..', '.###..', '.###..', '......', '......']);
  });

  it('returns all zeros for fewer than 3 points', () => {
    const mask = rasterPolygon(
      [
        [0, 0],
        [1, 1],
      ],
      4,
      4,
    );
    expect([...mask]).toEqual(new Array(16).fill(0));
  });
});

describe('dilate', () => {
  it('grows a single pixel into a square of side 2r+1', () => {
    const mask = new Uint8Array(7 * 7);
    mask[3 * 7 + 3] = 1;
    const out = dilate(mask, 7, 7, 1);
    expect(grid(out, 7, 7)).toEqual(['.......', '.......', '..###..', '..###..', '..###..', '.......', '.......']);
  });

  it('is a no-op copy for r <= 0', () => {
    const mask = new Uint8Array([1, 0, 1, 0]);
    expect(dilate(mask, 2, 2, 0)).toEqual(mask);
  });
});

describe('erode', () => {
  it('shrinks a filled block, the inverse of dilate', () => {
    const mask = new Uint8Array(5 * 5);
    for (let y = 1; y <= 3; y += 1) for (let x = 1; x <= 3; x += 1) mask[y * 5 + x] = 1;
    const out = erode(mask, 5, 5, 1);
    expect(grid(out, 5, 5)).toEqual(['.....', '.....', '..#..', '.....', '.....']);
  });
});

describe('closeMask', () => {
  it('fills a one-pixel gap between two blobs within reach', () => {
    const mask = new Uint8Array(5 * 1);
    mask[0] = 1;
    mask[2] = 1;
    const out = closeMask(mask, 5, 1, 1);
    expect([...out.slice(0, 3)]).toEqual([1, 1, 1]);
  });
});

describe('distanceTo', () => {
  it('is 0 on the mask and grows with straight and diagonal steps', () => {
    const mask = new Uint8Array(3 * 3);
    mask[0] = 1;
    const d = distanceTo(mask, 3, 3);
    expect(d[0]).toBe(0);
    expect(d[1]).toBe(1);
    expect(d[3]).toBe(1);
    expect(d[4]).toBeCloseTo(Math.SQRT2, 5);
  });

  it('leaves unreached pixels at Infinity when the mask is empty', () => {
    const d = distanceTo(new Uint8Array(4), 2, 2);
    expect([...d]).toEqual([Infinity, Infinity, Infinity, Infinity]);
  });
});

describe('components and removeSmall', () => {
  it('labels two separate blobs with their own areas', () => {
    const mask = new Uint8Array(5 * 1);
    mask[0] = 1;
    mask[1] = 1;
    mask[3] = 1;
    const { labels, areas } = components(mask, 5, 1);
    expect(labels[0]).toBe(labels[1]);
    expect(labels[0]).not.toBe(labels[3]);
    expect(areas[labels[0]!]).toBe(2);
    expect(areas[labels[3]!]).toBe(1);
  });

  it('drops components under the area threshold', () => {
    const mask = new Uint8Array(5 * 1);
    mask[0] = 1;
    mask[1] = 1;
    mask[3] = 1;
    const out = removeSmall(mask, 5, 1, 2);
    expect([...out]).toEqual([1, 1, 0, 0, 0]);
  });
});

describe('columnRuns', () => {
  it('bridges a gap within tolerance but not a wider one', () => {
    const h = 12;
    const mask = new Uint8Array(h);
    for (const y of [1, 2, 3, 5, 6, 9]) mask[y] = 1;
    const runs = columnRuns(mask, 1, h, 0, 1, 2);
    expect(runs).toEqual([{ x: 0, y0: 1, y1: 6 }]);
  });

  it('drops a run shorter than minLen', () => {
    const h = 5;
    const mask = new Uint8Array(h);
    mask[2] = 1;
    expect(columnRuns(mask, 1, h, 0, 0, 2)).toEqual([]);
  });
});
