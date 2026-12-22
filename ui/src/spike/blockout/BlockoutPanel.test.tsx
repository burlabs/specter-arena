import { Group } from 'three';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { publishSample, sampleFrame as sampleFrameForPanel, unpublishSample } from '../../../test-support/arena-frame.ts';
import { BlockoutPanel } from './BlockoutPanel.tsx';
import type { RendererLike } from './blockoutRenderer.ts';
import { WORLD_DEPTH } from './worldConfig.ts';

type Observer = { callback: ResizeObserverCallback; disconnected: boolean };
let observers: Observer[] = [];
let renderer: { render: ReturnType<typeof vi.fn>; setSize: ReturnType<typeof vi.fn>; dispose: ReturnType<typeof vi.fn> };
const createRenderer = vi.fn((): RendererLike => {
  renderer = { render: vi.fn(), setSize: vi.fn(), dispose: vi.fn() };
  return { ...renderer, capabilities: { isWebGL2: true }, getContext: () => ({ RENDERER: 1, getExtension: () => null, getParameter: () => 'STUB GPU' }) } as unknown as RendererLike;
});

beforeEach(() => {
  observers = [];
  createRenderer.mockClear();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      entry: Observer;
      constructor(callback: ResizeObserverCallback) {
        this.entry = { callback, disconnected: false };
        observers.push(this.entry);
      }
      observe() {}
      disconnect() {
        this.entry.disconnected = true;
      }
    },
  );
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 800 });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => 400 });
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.head.querySelectorAll('[data-specter-arena-blockout]').forEach((node) => node.remove());
  delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
  delete (HTMLElement.prototype as { clientHeight?: number }).clientHeight;
});

const camera = () => screen.getByTestId('blockout-camera').textContent ?? '';
const button = (name: string) => screen.getByRole('button', { name });

describe('BlockoutPanel with the Arena frame', () => {
  afterEach(unpublishSample);

  it('says there is no frame until the Arena publishes one', () => {
    render(<BlockoutPanel createRenderer={createRenderer} />);
    expect(screen.getByTestId('blockout-entities').textContent).toBe('none yet');
  });

  it('reads the frame the Arena published and redraws when the next one arrives', async () => {
    publishSample();
    render(<BlockoutPanel createRenderer={createRenderer} />);
    await waitFor(() => expect(screen.getByTestId('blockout-entities').textContent).toBe('2 Bots and 2 tasks, live frame, generation 0'));
    const before = renderer.render.mock.calls.length;
    act(() => {
      publishSample({ ...sampleFrameForPanel(), generation: 1 });
    });
    await waitFor(() => expect(screen.getByTestId('blockout-entities').textContent).toContain('generation 1'));
    expect(renderer.render.mock.calls.length).toBeGreaterThan(before);
  });
});

describe('BlockoutPanel route overlay', () => {
  afterEach(unpublishSample);

  it('is off by default, toggles on and off, and shows the slot assignment readout', async () => {
    publishSample();
    render(<BlockoutPanel createRenderer={createRenderer} />);
    expect(screen.queryByTestId('route-overlay')).toBeNull();
    await waitFor(() => expect(screen.getByTestId('blockout-routes').textContent).toBe('routes r1, obstacles r2; 4 seated, 0 list-only, 0 with no route'));
    const toggle = button('Route overlay');
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('route-overlay')).toBeTruthy();
    expect(document.querySelectorAll('[data-slot][data-used-by]:not([data-used-by=""])')).toHaveLength(4);
    fireEvent.click(toggle);
    expect(screen.queryByTestId('route-overlay')).toBeNull();
  });

  it('says there are no routes before a frame arrives', () => {
    render(<BlockoutPanel createRenderer={createRenderer} />);
    expect(screen.getByTestId('blockout-routes').textContent).toBe('none yet');
  });
});

describe('BlockoutPanel', () => {
  it('mounts a scoped style, renders a first frame and reports the renderer', async () => {
    render(<BlockoutPanel createRenderer={createRenderer} />);
    expect(document.head.querySelector('[data-specter-arena-blockout]')).not.toBeNull();
    expect(camera()).toBe('center 0.00, 0.00; zoom 1.000');
    expect(screen.getByTestId('blockout-viewport').textContent).toBe('800 x 400');
    await waitFor(() => expect(renderer.render).toHaveBeenCalled());
    expect(screen.getByText('STUB GPU')).toBeTruthy();
    expect(screen.getByTestId('blockout-markers').textContent).toMatch(/ally-entry \d+,\d+; foe-entry/);
    expect(screen.getByTestId('blockout-minimap')).toBeTruthy();
  });

  it('zooms within bounds, pans only when zoomed, and fits again', () => {
    render(<BlockoutPanel createRenderer={createRenderer} />);
    fireEvent.click(button('Pan left'));
    expect(camera()).toBe('center 0.00, 0.00; zoom 1.000');
    fireEvent.click(button('Zoom out'));
    expect(camera()).toContain('zoom 1.000');
    for (let index = 0; index < 8; index += 1) fireEvent.click(button('Zoom in'));
    expect(camera()).toContain('zoom 4.000');
    for (const name of ['Pan left', 'Pan right', 'Pan up', 'Pan down']) fireEvent.click(button(name));
    fireEvent.click(button('Pan left'));
    expect(camera()).not.toContain('center 0.00, 0.00');
    fireEvent.click(button('Fit'));
    expect(camera()).toBe('center 0.00, 0.00; zoom 1.000');
  });

  it('keeps the logical camera when the container is resized', () => {
    render(<BlockoutPanel createRenderer={createRenderer} />);
    fireEvent.click(button('Zoom in'));
    const before = camera();
    act(() => observers[0]!.callback([{ contentRect: { width: 400, height: 300 } } as ResizeObserverEntry], {} as ResizeObserver));
    expect(screen.getByTestId('blockout-viewport').textContent).toBe('400 x 300');
    expect(camera()).toBe(before);
    expect(renderer.setSize).toHaveBeenLastCalledWith(400, 300, false);
    act(() => observers[0]!.callback([], {} as ResizeObserver));
    expect(screen.getByTestId('blockout-viewport').textContent).toBe('400 x 300');
  });

  it('opens and closes the inspector without touching the camera', () => {
    render(<BlockoutPanel createRenderer={createRenderer} />);
    const toggle = button('Inspector');
    expect(screen.queryByTestId('blockout-inspector')).toBeNull();
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('blockout-inspector').textContent).toContain('Allied entry: u 0.240, v 0.635');
    fireEvent.click(toggle);
    expect(screen.queryByTestId('blockout-inspector')).toBeNull();
    expect(camera()).toContain('zoom 1.000');
  });

  it('pans by dragging the canvas and ignores moves without a press', () => {
    render(<BlockoutPanel createRenderer={createRenderer} />);
    const canvas = screen.getByTestId('blockout-canvas');
    for (let index = 0; index < 3; index += 1) fireEvent.click(button('Zoom in'));
    const zoomed = camera();
    fireEvent.pointerMove(canvas, { clientX: 100, clientY: 100 });
    expect(camera()).toBe(zoomed);
    fireEvent.pointerDown(canvas, { clientX: 100, clientY: 100, pointerId: 1 });
    fireEvent.pointerMove(canvas, { clientX: 140, clientY: 90, pointerId: 1 });
    const dragged = camera();
    expect(dragged).not.toBe(zoomed);
    fireEvent.pointerUp(canvas, { pointerId: 1 });
    fireEvent.pointerMove(canvas, { clientX: 200, clientY: 200 });
    expect(camera()).toBe(dragged);
    fireEvent.pointerDown(canvas, { clientX: 1, clientY: 1, pointerId: 1 });
    fireEvent.pointerCancel(canvas, { pointerId: 1 });
    fireEvent.pointerMove(canvas, { clientX: 50, clientY: 50 });
    expect(camera()).toBe(dragged);
  });

  it('zooms with the wheel about the pointer and prevents page scroll', () => {
    render(<BlockoutPanel createRenderer={createRenderer} />);
    const stage = screen.getByTestId('blockout-stage');
    const zoomIn = new WheelEvent('wheel', { deltaY: -100, clientX: 600, clientY: 100, cancelable: true, bubbles: true });
    act(() => {
      stage.dispatchEvent(zoomIn);
    });
    expect(zoomIn.defaultPrevented).toBe(true);
    expect(camera()).toContain('zoom 1.100');
    act(() => {
      stage.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true }));
    });
    expect(camera()).toContain('zoom 1.000');
  });

  it('recentres from the minimap', () => {
    render(<BlockoutPanel createRenderer={createRenderer} />);
    for (let index = 0; index < 4; index += 1) fireEvent.click(button('Zoom in'));
    const svg = screen.getByTestId('blockout-minimap');
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 50 }) as DOMRect;
    fireEvent.click(svg, { clientX: 100, clientY: 50 });
    expect(camera()).toContain(`${(WORLD_DEPTH / 2) * (1 - 1 / 2.44140625)}`.slice(0, 4));
  });

  it('measures frame time through the renderer', async () => {
    vi.stubGlobal('requestAnimationFrame', (callback: (t: number) => void) => (queueMicrotask(() => callback(performance.now())), 1));
    render(<BlockoutPanel createRenderer={createRenderer} />);
    expect(screen.getByTestId('blockout-frame').textContent).toContain('not measured');
    fireEvent.click(button('Measure frame time'));
    await waitFor(() => expect(screen.getByTestId('blockout-frame').textContent).toContain('120 frames'));
  });

  it('shows one line and leaves the page up when WebGL is unavailable', () => {
    const failing = () => {
      throw new Error('no webgl');
    };
    render(<BlockoutPanel createRenderer={failing} />);
    expect(screen.getByRole('status').textContent).toContain('WebGL unavailable: no webgl');
    fireEvent.click(button('Zoom in'));
    expect(camera()).toContain('zoom 1.250');
    fireEvent.click(button('Measure frame time'));
  });

  it('disposes the renderer and the observer on unmount, and survives repeated mounts', () => {
    for (let index = 0; index < 20; index += 1) {
      const { unmount } = render(<BlockoutPanel createRenderer={createRenderer} />);
      unmount();
      expect(renderer.dispose).toHaveBeenCalledTimes(1);
    }
    expect(observers.every((observer) => observer.disconnected)).toBe(true);
    expect(document.head.querySelectorAll('[data-specter-arena-blockout]')).toHaveLength(0);
  });
});

describe('BlockoutPanel selection', () => {
  afterEach(unpublishSample);

  async function zoomedOnBots(select = vi.fn()) {
    publishSample(sampleFrameForPanel(), select);
    render(<BlockoutPanel createRenderer={createRenderer} />);
    for (let index = 0; index < 6; index += 1) fireEvent.click(button('Zoom in'));
    await waitFor(() => expect(document.querySelectorAll('[data-testid="actor-labels"] [data-actor]').length).toBeGreaterThan(0));
    const canvas = screen.getByTestId('blockout-canvas');
    const label = document.querySelector<HTMLElement>('[data-testid="actor-labels"] [data-actor^="spike-test"]')!;
    const head = { x: Number.parseInt(label.style.left, 10), y: Number.parseInt(label.style.top, 10) };
    return { canvas, head, select, actor: label.dataset.actor! };
  }

  const clickAt = (canvas: HTMLElement, x: number, y: number) => {
    fireEvent.pointerDown(canvas, { clientX: x, clientY: y, pointerId: 1 });
    fireEvent.pointerUp(canvas, { clientX: x, clientY: y, pointerId: 1 });
  };

  it('selects the actor under a click through the Arena seam, and not when the pointer was dragged', async () => {
    const { canvas, head, select } = await zoomedOnBots();
    let hit: string | null = null;
    for (let dy = 0; dy < 140 && hit === null; dy += 2) {
      select.mockClear();
      clickAt(canvas, head.x, head.y + dy);
      if (select.mock.calls.length > 0) hit = (select.mock.calls[0]![0] as { bindingId?: string; workId?: string }).bindingId ?? (select.mock.calls[0]![0] as { workId: string }).workId;
    }
    expect(hit).not.toBeNull();
    select.mockClear();
    const before = camera();
    fireEvent.pointerDown(canvas, { clientX: head.x, clientY: head.y + 40, pointerId: 1 });
    fireEvent.pointerMove(canvas, { clientX: head.x + 30, clientY: head.y + 40, pointerId: 1 });
    fireEvent.pointerUp(canvas, { clientX: head.x + 30, clientY: head.y + 40, pointerId: 1 });
    expect(select).not.toHaveBeenCalled();
    expect(camera()).not.toBe(before);
  });

  it('does nothing when the click lands on open ground or no Arena is published', async () => {
    const { canvas, select } = await zoomedOnBots();
    clickAt(canvas, 2, 2);
    expect(select).not.toHaveBeenCalled();
    unpublishSample();
    clickAt(canvas, 400, 200);
  });

  it('names the selected entity in a live region and shows it selected in the minimap and on its label', async () => {
    const frame = sampleFrameForPanel();
    publishSample({ ...frame, selection: { kind: 'specter', bindingId: frame.specters[1]!.bindingId } });
    render(<BlockoutPanel createRenderer={createRenderer} />);
    await waitFor(() => expect(screen.getByTestId('blockout-selected').textContent).toBe(`Selected: ${frame.specters[1]!.displayName}. Press Enter on the scene to move to the rail and List.`));
    expect(screen.getByTestId('blockout-selected').getAttribute('aria-live')).toBe('polite');
    await waitFor(() => expect(screen.getByTestId('blockout-minimap').querySelectorAll('.minimap-actor.is-selected')).toHaveLength(1));
    expect(document.querySelector('.actor-label.is-selected')?.getAttribute('data-actor')).toBe(frame.specters[1]!.bindingId);
    expect(screen.getByTestId('blockout-minimap').querySelectorAll('.minimap-actor')).toHaveLength(4);
  });

  it('says nothing is selected when nothing is', () => {
    publishSample();
    render(<BlockoutPanel createRenderer={createRenderer} />);
    expect(screen.getByTestId('blockout-selected').textContent).toBe('Nothing selected.');
  });

  it('hands focus to the Arena rail on Enter or Space, clears the selection on Escape, and leaves other keys alone', async () => {
    const select = vi.fn();
    publishSample(sampleFrameForPanel(), select);
    render(
      <>
        <button className="sa-arena-rail__row" aria-pressed="true">
          Bot
        </button>
        <BlockoutPanel createRenderer={createRenderer} />
      </>,
    );
    const canvas = screen.getByTestId('blockout-canvas');
    expect(canvas.getAttribute('tabindex')).toBe('0');
    canvas.focus();
    fireEvent.keyDown(canvas, { key: 'Enter' });
    expect(document.activeElement?.className).toBe('sa-arena-rail__row');
    canvas.focus();
    fireEvent.keyDown(canvas, { key: ' ' });
    expect(document.activeElement?.className).toBe('sa-arena-rail__row');
    fireEvent.keyDown(canvas, { key: 'Escape' });
    expect(select).toHaveBeenCalledWith(null);
    select.mockClear();
    fireEvent.keyDown(canvas, { key: 'a' });
    expect(select).not.toHaveBeenCalled();
  });
});

describe('BlockoutPanel Haunted Tree readout', () => {
  it('says "none" without a loader, then loading, then the placed asset with its sha256, and the failure reason otherwise', async () => {
    const { unmount } = render(<BlockoutPanel createRenderer={createRenderer} />);
    expect(screen.getByTestId('blockout-tree').textContent).toBe('none');
    unmount();
    let resolve: (asset: { scene: Group; clip: null; bytes: number; sha256: string }) => void = () => {};
    const loadTree = () => new Promise<{ scene: Group; clip: null; bytes: number; sha256: string }>((next) => (resolve = next));
    const placed = render(<BlockoutPanel createRenderer={createRenderer} loadTree={loadTree} />);
    expect(screen.getByTestId('blockout-tree').textContent).toBe('loading');
    await act(async () => resolve({ scene: new Group(), clip: null, bytes: 12, sha256: 'ff' }));
    expect(screen.getByTestId('blockout-tree').textContent).toBe('placed, 1 instance, 12 bytes, sha256 ff');
    placed.unmount();
    render(<BlockoutPanel createRenderer={createRenderer} loadTree={() => Promise.reject(new Error('HTTP 403'))} />);
    await waitFor(() => expect(screen.getByTestId('blockout-tree').textContent).toBe('failed: HTTP 403'));
  });
});
