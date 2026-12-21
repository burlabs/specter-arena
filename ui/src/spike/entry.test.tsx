import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fake } from '../../test-support/fake-three.ts';
import { SPIKE_FLAG_KEY } from './spikeScene.ts';

vi.mock('three', async () => (await import('../../test-support/fake-three.ts')).fakeThree);
vi.mock('three/examples/jsm/loaders/GLTFLoader.js', async () => (await import('../../test-support/fake-three.ts')).fakeGltfLoader);
vi.mock('./blockout/BlockoutPanel.tsx', () => ({ BlockoutPanel: () => <section aria-label="blockout stand-in" /> }));
vi.mock('./blockout/HostBlockoutPanel.tsx', () => ({ HostBlockoutPanel: () => <section aria-label="blockout stand-in" /> }));
vi.mock('../mount.tsx', () => ({ default: () => <h1>release app</h1> }));

const { default: SpecterArenaSpikeApp, ThreeSpikePanel } = await import('./entry.tsx');

beforeEach(() => {
  fake.reset();
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 403 })));
  URL.createObjectURL = vi.fn(() => 'blob:fake');
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe('spike entry', () => {
  it('renders exactly the release app while the run-time flag is off', () => {
    render(<SpecterArenaSpikeApp />);
    expect(screen.getByRole('heading', { name: 'release app' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: /Three\.js spike/ })).toBeNull();
    expect(screen.queryByRole('region', { name: 'blockout stand-in' })).toBeNull();
    expect(fake.renderers).toHaveLength(0);
  });

  it('adds the developer panel beside the release app when the flag is on', () => {
    window.localStorage.setItem(SPIKE_FLAG_KEY, '{"v":1,"on":true}');
    render(<SpecterArenaSpikeApp />);
    expect(screen.getByRole('heading', { name: 'release app' })).toBeTruthy();
    expect(screen.getByRole('region', { name: /Three\.js spike/ })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'blockout stand-in' })).toBeTruthy();
  });

  it('exports the panel by name for the measurement harness', () => {
    render(<ThreeSpikePanel />);
    expect(screen.getByRole('region', { name: /Three\.js spike/ })).toBeTruthy();
  });
});
