// SPECTER-SPIKE-ONLY
import { describe, expect, it } from 'vitest';
import { MAP_H, MAP_W, ORBIT_LIMIT_DEG, clampOrbit, groundOf, navToPixel, pixelToNav } from './geometry.ts';

describe('clampOrbit', () => {
  it('limits the orbit to +-10 degrees', () => {
    expect(ORBIT_LIMIT_DEG).toBe(10);
    expect(clampOrbit(10)).toBe(10);
    expect(clampOrbit(15)).toBe(10);
    expect(clampOrbit(-90)).toBe(-10);
    expect(clampOrbit(3.5)).toBe(3.5);
  });
  it('treats a non-finite angle as head-on', () => {
    expect(clampOrbit(Number.NaN)).toBe(0);
    expect(clampOrbit(Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe('pixel and nav mapping', () => {
  it('round-trips pixels through the nav world', () => {
    const nav = pixelToNav(400, 300);
    const px = navToPixel(nav.x, nav.z);
    expect(px.u).toBeCloseTo(400);
    expect(px.v).toBeCloseTo(300);
    expect(navToPixel(0, 0)).toEqual({ u: MAP_W / 2, v: MAP_H / 2 });
  });
  it('stretches ground depth by 1 / sin(elevation)', () => {
    expect(groundOf(10, 100).z).toBeGreaterThan(100);
    expect(groundOf(10, 100).x).toBe(10);
  });
});
