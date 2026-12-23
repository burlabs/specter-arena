// SPECTER-SPIKE-ONLY
import { describe, expect, it } from 'vitest';
import { buildNavConfig, isFootprint, packBits, unpackBits } from './paintedNav.ts';
import type { NavData } from './paintedNav.ts';
import { MAP_H, MAP_W } from './geometry.ts';

describe('packBits and unpackBits', () => {
  it('round-trips an arbitrary bit pattern', () => {
    const bits = new Uint8Array([1, 0, 1, 1, 0, 0, 1, 0, 1, 1]);
    const text = packBits(bits);
    expect(unpackBits(text, bits.length)).toEqual(bits);
  });

  it('round-trips an all-zero and an all-one pattern', () => {
    const zeros = new Uint8Array(16);
    const ones = new Uint8Array(16).fill(1);
    expect(unpackBits(packBits(zeros), 16)).toEqual(zeros);
    expect(unpackBits(packBits(ones), 16)).toEqual(ones);
  });
});

describe('isFootprint', () => {
  const grid = { cell: 4, cols: 2, rows: 2, bits: '' };

  it('treats any point outside the painting as blocked', () => {
    const bits = new Uint8Array(4);
    expect(isFootprint(grid, bits, -1, 0)).toBe(true);
    expect(isFootprint(grid, bits, 0, -1)).toBe(true);
    expect(isFootprint(grid, bits, MAP_W, 0)).toBe(true);
    expect(isFootprint(grid, bits, 0, MAP_H)).toBe(true);
  });

  it('reads the cell the point falls into', () => {
    const bits = new Uint8Array([0, 1, 0, 0]); // cols=2: cell (1,0) is index 1
    expect(isFootprint(grid, bits, 5, 1)).toBe(true);
    expect(isFootprint(grid, bits, 1, 1)).toBe(false);
  });
});

describe('buildNavConfig', () => {
  const data: NavData = {
    centerlines: [{ id: 'path-1', points: [[10, 10], [20, 20]] }],
    plazas: [{ id: 'plaza-ally', u: 0, v: 0, r: 50 }],
    clearings: [{ id: 'clearing-1', u: 100, v: 100, r: 30 }],
    decks: [{ id: 'bridge-n', u: 50, v: 50, tu: 10, tv: 0, length: 40, halfWidth: 12 }],
    blockers: [{ id: 'b0', u: 5, v: 5, r: 8 }],
    entries: { ally: [0, 0], foe: [100, 100], grove: [50, 50] },
    foot: { cell: 4, cols: 2, rows: 2, bits: '' },
  };

  it('turns every centerline, plaza and clearing into a walkable surface', () => {
    const config = buildNavConfig(data);
    const ids = config.surfaces.map((s) => s.id);
    expect(ids).toEqual(['path-1', 'plaza-ally', 'clearing-1']);
  });

  it('turns blockers into rock blockers and decks into a normalised tangent', () => {
    const config = buildNavConfig(data);
    expect(config.blockers).toHaveLength(1);
    expect(config.blockers[0]!.kind).toBe('rock');
    const [deck] = config.decks;
    const len = Math.hypot(deck!.tangent.x, deck!.tangent.z);
    expect(len).toBeCloseTo(1, 5);
  });

  it('maps the three named entries to distinct world points', () => {
    const config = buildNavConfig(data);
    expect(config.entries.ally).not.toEqual(config.entries.foe);
    expect(config.entries.foe).not.toEqual(config.entries.grove);
    expect(config.entries.ally).not.toEqual(config.entries.grove);
  });

  it('avoids a division by zero when a deck direction is zero, rather than producing NaN', () => {
    const zeroDeck: NavData = { ...data, decks: [{ id: 'bridge-z', u: 0, v: 0, tu: 0, tv: 0, length: 10, halfWidth: 5 }] };
    const config = buildNavConfig(zeroDeck);
    expect(config.decks[0]!.tangent).toEqual({ x: 0, z: 0 });
  });
});
