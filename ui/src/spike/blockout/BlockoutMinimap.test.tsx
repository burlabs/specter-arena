import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FIT_CAMERA, viewportOutline } from './blockoutCamera.ts';
import { BlockoutMinimap } from './BlockoutMinimap.tsx';
import { MARKERS, WORLD_DEPTH, WORLD_WIDTH } from './worldConfig.ts';

const VIEWPORT = { width: 1000, height: 500 };

describe('BlockoutMinimap', () => {
  it('draws the world, the markers and a viewport polygon taken from the camera frustum', () => {
    const camera = { centerX: 10, centerZ: 5, zoom: 2 };
    const { container } = render(<BlockoutMinimap camera={camera} viewport={VIEWPORT} onRecenter={vi.fn()} />);
    expect(container.querySelectorAll('circle.minimap-marker')).toHaveLength(MARKERS.length);
    const expected = viewportOutline(camera, VIEWPORT).map((point) => `${point.x},${point.z}`).join(' ');
    expect(screen.getByTestId('blockout-minimap-viewport').getAttribute('points')).toBe(expected);
    expect(screen.getByTestId('blockout-minimap').getAttribute('viewBox')).toBe(`${-WORLD_WIDTH / 2} ${-WORLD_DEPTH / 2} ${WORLD_WIDTH} ${WORLD_DEPTH}`);
  });

  it('recentres on the clicked world point', () => {
    const onRecenter = vi.fn();
    render(<BlockoutMinimap camera={FIT_CAMERA} viewport={VIEWPORT} onRecenter={onRecenter} />);
    const svg = screen.getByTestId('blockout-minimap');
    svg.getBoundingClientRect = () => ({ left: 10, top: 20, width: 200, height: 100 }) as DOMRect;
    fireEvent.click(svg, { clientX: 110, clientY: 120 });
    expect(onRecenter).toHaveBeenCalledWith({ x: 0, z: WORLD_DEPTH / 2 });
  });

  it('ignores a click when the map has no size', () => {
    const onRecenter = vi.fn();
    render(<BlockoutMinimap camera={FIT_CAMERA} viewport={VIEWPORT} onRecenter={onRecenter} />);
    fireEvent.click(screen.getByTestId('blockout-minimap'));
    expect(onRecenter).not.toHaveBeenCalled();
  });
});
