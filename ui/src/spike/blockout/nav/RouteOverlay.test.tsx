import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FIT_CAMERA } from '../blockoutCamera.ts';
import { assignSlots } from './assignment.ts';
import { botIds, frameOf, taskSpecs } from './navTestKit.ts';
import { overlayGeometry } from './overlayGeometry.ts';
import { PILOT_NAV } from './pilotNav.ts';
import { RouteOverlay } from './RouteOverlay.tsx';

const VIEWPORT = { width: 800, height: 420 };

describe('overlayGeometry', () => {
  it('keeps footprints, inflated footprints and visual bounds as separate polygon sets', () => {
    const geometry = overlayGeometry(PILOT_NAV, undefined);
    const bounds = (ids: readonly { id: string; points: readonly { x: number; z: number }[] }[], id: string) => {
      const polygon = ids.find((candidate) => candidate.id === id)!;
      const xs = polygon.points.map((point) => point.x);
      return Math.max(...xs) - Math.min(...xs);
    };
    expect(bounds(geometry.inflated, 'rock-1:inflated')).toBeGreaterThan(bounds(geometry.footprints, 'rock-1'));
    expect(geometry.visualBounds.map((polygon) => polygon.id)).toContain('tree-canopy');
    expect(geometry.footprints.map((polygon) => polygon.id)).toContain('tree-trunk');
    expect(bounds(geometry.visualBounds, 'tree-canopy')).toBeGreaterThan(bounds(geometry.footprints, 'tree-trunk') * 1.5);
    expect(geometry.decks).toHaveLength(1);
    expect(geometry.paths).toEqual([]);
    expect(geometry.slots.every((slot) => slot.usedBy === null)).toBe(true);
  });

  it('marks used slots and draws one path per staged pair, over the deck', () => {
    const bots = botIds(3);
    const assignment = assignSlots(PILOT_NAV, frameOf(bots, taskSpecs(3, (index) => [bots[index]!])));
    const geometry = overlayGeometry(PILOT_NAV, assignment);
    expect(geometry.slots.filter((slot) => slot.usedBy !== null)).toHaveLength(6);
    expect(geometry.paths).toHaveLength(3);
    expect(geometry.paths.every((path) => path.layerChanges && path.status === 'staged')).toBe(true);
  });

  it('skips pairs that have no seat', () => {
    const bots = botIds(1);
    const frame = frameOf(bots, [{ taskId: 'tsk_001', engagedBy: bots, placed: false }]);
    expect(overlayGeometry(PILOT_NAV, assignSlots(PILOT_NAV, frame)).paths).toEqual([]);
  });
});

describe('RouteOverlay', () => {
  it('draws every layer, the slots and the paths, and projects with the camera', () => {
    const bots = botIds(2);
    const assignment = assignSlots(PILOT_NAV, frameOf(bots, taskSpecs(2, (index) => [bots[index]!])));
    const { getByTestId, container } = render(<RouteOverlay config={PILOT_NAV} assignment={assignment} camera={FIT_CAMERA} viewport={VIEWPORT} />);
    const svg = getByTestId('route-overlay');
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    for (const layer of ['walkable', 'decks', 'visual-bounds', 'footprints', 'inflated', 'paths', 'slots']) expect(container.querySelector(`[data-layer="${layer}"]`)).not.toBeNull();
    expect(container.querySelectorAll('[data-path]')).toHaveLength(2);
    expect(container.querySelectorAll('[data-slot][data-used-by]:not([data-used-by=""])')).toHaveLength(4);
    const slot = container.querySelector('[data-slot]')!;
    const zoomed = render(<RouteOverlay config={PILOT_NAV} assignment={assignment} camera={{ ...FIT_CAMERA, zoom: 2 }} viewport={VIEWPORT} />).container.querySelector('[data-slot]')!;
    expect(zoomed.getAttribute('cx')).not.toBe(slot.getAttribute('cx'));
  });

  it('renders with no assignment yet', () => {
    const { container } = render(<RouteOverlay config={PILOT_NAV} assignment={undefined} camera={FIT_CAMERA} viewport={VIEWPORT} />);
    expect(container.querySelectorAll('[data-path]')).toHaveLength(0);
    expect(container.querySelectorAll('[data-slot]').length).toBeGreaterThan(30);
  });
});
