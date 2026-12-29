import { describe, expect, it } from 'vitest';
import { ribbonData } from './ribbon.ts';

describe('ribbonData', () => {
  it('builds a strip of the given width centred on the path, lifted above the height function', () => {
    const { positions, indices } = ribbonData([{ x: 0, z: 0 }, { x: 10, z: 0 }], 4, 10, () => 1, 0.5);
    expect(positions).toEqual([0, 1.5, -2, 0, 1.5, 2, 10, 1.5, -2, 10, 1.5, 2]);
    expect(indices).toEqual([0, 1, 2, 1, 3, 2]);
  });

  it('cuts long segments into steps that follow the height', () => {
    const { positions, indices } = ribbonData([{ x: 0, z: 0 }, { x: 10, z: 0 }], 2, 2.5, (x) => x, 0);
    expect(positions.length / 6).toBe(5);
    expect(indices).toHaveLength(4 * 6);
    expect(positions[7]).toBe(2.5);
  });

  it('skips zero-length segments and handles a single point', () => {
    expect(ribbonData([{ x: 1, z: 1 }, { x: 1, z: 1 }], 2, 1, () => 0, 0)).toEqual({ positions: [], indices: [] });
    expect(ribbonData([{ x: 1, z: 1 }], 2, 1, () => 0, 0).positions).toEqual([]);
  });

  it('keeps every index inside the vertex list for the real lane', async () => {
    const { PILOT, surfaceHeight } = await import('./worldConfig.ts');
    const { positions, indices } = ribbonData(PILOT.lane, PILOT.laneWidth, 1.5, surfaceHeight, 0.06);
    expect(Math.max(...indices)).toBeLessThan(positions.length / 3);
  });
});
