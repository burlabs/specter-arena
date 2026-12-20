import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { publishSample, sampleFrame, unpublishSample } from '../../test-support/arena-frame.ts';
import { fake } from '../../test-support/fake-three.ts';
import { SPIKE_MARKER } from './spikeScene.ts';
import { SpikeBoundary } from './ThreeSpikePanel.tsx';

vi.mock('three', async () => (await import('../../test-support/fake-three.ts')).fakeThree);
vi.mock('three/examples/jsm/loaders/GLTFLoader.js', async () => (await import('../../test-support/fake-three.ts')).fakeGltfLoader);

const { ThreeSpikePanel } = await import('./ThreeSpikePanel.tsx');

const frames = new Map<number, FrameRequestCallback>();
let nextFrame = 1;

beforeEach(() => {
  publishSample();
  fake.reset();
  frames.clear();
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frames.set(nextFrame, callback);
    return nextFrame++;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
  vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 403 })));
  URL.createObjectURL = vi.fn(() => 'blob:fake');
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  vi.unstubAllGlobals();
  unpublishSample();
});

describe('ThreeSpikePanel', () => {
  it('shows the labelled developer panel, the canvas with an accessible name and the readout', async () => {
    render(<ThreeSpikePanel />);
    const panel = screen.getByRole('region', { name: 'Three.js spike (developer only)' });
    expect(panel.getAttribute('data-specter-spike')).toBe(SPIKE_MARKER);
    expect(panel.textContent).toContain('TEST FIXTURE');
    expect(screen.getByRole('img', { name: /Three\.js test scene/ })).toBeTruthy();
    await act(async () => undefined);
    const readout = screen.getByTestId('spike-readout').textContent ?? '';
    expect(readout).toContain('WebGL2yes');
    expect(readout).toContain('FAKE GPU (unmasked)');
    expect(readout).toContain('three187');
  });

  it('injects one scoped style and removes it on unmount', () => {
    const { unmount } = render(<ThreeSpikePanel />);
    expect(document.head.querySelectorAll('style[data-specter-arena-spike]')).toHaveLength(1);
    unmount();
    expect(document.head.querySelectorAll('style[data-specter-arena-spike]')).toHaveLength(0);
  });

  it('selects through the keyboard buttons and clears', async () => {
    render(<ThreeSpikePanel />);
    await act(async () => undefined);
    fireEvent.click(screen.getByRole('button', { name: 'Select spike-test-b' }));
    expect(screen.getByTestId('spike-readout').textContent).toContain('selectedspike-test-b');
    fireEvent.click(screen.getByRole('button', { name: 'Clear selection' }));
    expect(screen.getByTestId('spike-readout').textContent).toContain('selectednone');
  });

  it('offers a keyboard button for each Bot and task of the published frame and follows a new frame', async () => {
    const { rerender } = render(<ThreeSpikePanel />);
    await act(async () => undefined);
    const frame = sampleFrame();
    for (const id of [...frame.specters.map((specter) => specter.bindingId), ...frame.tasks.map((task) => task.taskId)]) expect(screen.getByRole('button', { name: `Select ${id}` })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Select spike-test-a' }));
    act(() => {
      publishSample({ ...frame, specters: frame.specters.slice(1), tasks: [] });
    });
    rerender(<ThreeSpikePanel />);
    expect(screen.queryByRole('button', { name: 'Select spike-test-a' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Select spike-test-b' })).toBeTruthy();
    expect(screen.getByTestId('spike-readout').textContent).toContain('selectednone');
  });

  it('shows no entity buttons before the Arena has published a frame', async () => {
    unpublishSample();
    render(<ThreeSpikePanel />);
    await act(async () => undefined);
    expect(screen.queryByRole('button', { name: /^Select / })).toBeNull();
    expect(screen.getByRole('button', { name: 'Clear selection' })).toBeTruthy();
  });

  it('shows the fallback line when WebGL is unavailable and the buttons still work', async () => {
    fake.failRenderer = new Error('no context');
    render(<ThreeSpikePanel />);
    await act(async () => undefined);
    expect(screen.getByTestId('spike-readout').textContent).toContain('WebGL unavailable: no context');
    fireEvent.click(screen.getByRole('button', { name: 'Select spike-test-a' }));
  });

  it('renders once with reduced motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    render(<ThreeSpikePanel />);
    expect(frames.size).toBe(0);
  });

  it('runs a loop without reduced motion, and ignores a missing matchMedia', () => {
    vi.stubGlobal('matchMedia', undefined);
    render(<ThreeSpikePanel />);
    expect(frames.size).toBe(1);
  });

  it('cancels the loop and disposes the renderer on unmount', () => {
    const { unmount } = render(<ThreeSpikePanel />);
    unmount();
    expect(frames.size).toBe(0);
    expect(fake.renderers[0]?.disposed).toBe(1);
  });
});

describe('SpikeBoundary', () => {
  it('shows one alert line instead of taking the page down', () => {
    const Broken = () => {
      throw new Error('boom');
    };
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(
      <>
        <p>surrounding page</p>
        <SpikeBoundary>
          <Broken />
        </SpikeBoundary>
      </>,
    );
    expect(screen.getByRole('alert').textContent).toBe('Three.js spike failed: boom');
    expect(screen.getByText('surrounding page')).toBeTruthy();
  });

  it('formats a thrown non-Error', () => {
    const Broken = () => {
      throw 'plain';
    };
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(
      <SpikeBoundary>
        <Broken />
      </SpikeBoundary>,
    );
    expect(screen.getByRole('alert').textContent).toBe('Three.js spike failed: plain');
  });
});
