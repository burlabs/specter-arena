import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HERO_IDS } from '../contracts/types';
import type { ExchangeSnapshot } from './exchangePlanner';
import { EMPTY_SNAPSHOT } from './exchangePlanner';
import { engagementVector } from './StrikeLayer';
import { UltimateLayer, phaseWindows, projectileAim, ultimateShotsOf } from './UltimateLayer';
import type { UltimateShot } from './UltimateLayer';
import { ULTIMATE_PHASES } from './ultimateManifest';
import { ULTIMATE_TIMING, ultimateImpactMs, ultimateTotalMs } from './ultimateTiming';

const touched = vi.hoisted(() => [] as string[]);
const sheetsOf = vi.hoisted(() => ({ ready: false, requested: [] as string[], settle: [] as Array<() => void> }));
vi.mock('./ultimateAssets', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./ultimateAssets')>()),
  touchUltimate: (heroId: string) => void touched.push(heroId),
  ultimateBitmapOf: (heroId: string, phase: string) => {
    if (!sheetsOf.ready) return null;
    sheetsOf.requested.push(`${heroId}-${phase}`);
    return new Promise((resolve) => sheetsOf.settle.push(() => resolve({ width: 6144, height: 384, close: () => void closed.push(`${heroId}-${phase}`), sheet: `${heroId}-${phase}` })));
  },
}));
const closed = vi.hoisted(() => [] as string[]);
const shown = vi.hoisted(() => [] as Array<{ canvas: HTMLCanvasElement; bitmap: unknown }>);
beforeEach(() => {
  touched.length = 0;
  sheetsOf.ready = false;
  sheetsOf.requested.length = 0;
  sheetsOf.settle.length = 0;
  closed.length = 0;
  shown.length = 0;
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement, kind: string) {
    if (kind !== 'bitmaprenderer') return null;
    const canvas = this;
    return { canvas, transferFromImageBitmap: (bitmap: unknown) => void shown.push({ canvas, bitmap }) } as never;
  });
  vi.useFakeTimers();
  vi.setSystemTime(2_000_000);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const geometry = { from: { x: 0.2, y: 0.5 }, to: { x: 0.6, y: 0.2 }, stageWidth: 1000, stageHeight: 500 };
const shot = (over: Partial<UltimateShot> = {}): UltimateShot => ({ key: 'a:1', heroId: 'vell', geometry, framePx: 132, startMs: Date.now() - (over.elapsedMs ?? 0), elapsedMs: 0, ...over });
const sheets = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>('.sa-ult__sheet')];
const prop = (element: HTMLElement | null | undefined, name: string) => element?.style.getPropertyValue(name);

describe('phaseWindows', () => {
  it.each(HERO_IDS)('lays the five phases of %s end to end, from 0 to the total', (heroId) => {
    const timing = ULTIMATE_TIMING[heroId];
    const windows = phaseWindows(timing);
    let cursor = 0;
    for (const phase of ULTIMATE_PHASES) {
      expect(windows[phase].startMs, phase).toBe(cursor);
      expect(windows[phase].durationMs, phase).toBe(timing[phase]);
      cursor += windows[phase].durationMs;
    }
    expect(cursor).toBe(ultimateTotalMs(timing));
    expect(windows.impact.startMs).toBe(ultimateImpactMs(timing));
  });
});

describe('projectileAim', () => {
  it('points right at the true angle, and mirrors instead of turning over for a target on the left', () => {
    expect(projectileAim(100, 0)).toEqual({ flip: 1, angleDeg: 0 });
    expect(projectileAim(100, 100).angleDeg).toBeCloseTo(45, 9);
    expect(projectileAim(100, -100).angleDeg).toBeCloseTo(-45, 9);
    expect(projectileAim(-100, 100)).toEqual({ flip: -1, angleDeg: expect.closeTo(-45, 9) });
    expect(projectileAim(-100, -100).angleDeg).toBeCloseTo(45, 9);
    expect(projectileAim(0, 80).angleDeg).toBeCloseTo(90, 9);
    expect(projectileAim(30, 400).angleDeg).toBeGreaterThan(80);
  });
});

describe('UltimateLayer', () => {
  it('draws five sheets per Ultimate in three groups, with no text, hidden from assistive technology', () => {
    const { container } = render(<UltimateLayer shots={[shot()]} />);
    const layer = container.firstElementChild as HTMLElement;
    expect(layer.className).toBe('sa-ult-layer');
    expect(layer.getAttribute('aria-hidden')).toBe('true');
    expect(layer.textContent).toBe('');
    expect(layer.querySelectorAll('[tabindex], a, button, input, img')).toHaveLength(0);
    expect(sheets(container).map((sheet) => sheet.getAttribute('data-phase'))).toEqual(['charge', 'launch', 'flight', 'impact', 'dissipate']);
    expect(layer.querySelector('.sa-ult__mover')?.querySelectorAll('.sa-ult__sheet')).toHaveLength(2);
    expect(layer.querySelector('.sa-ult__target')?.querySelectorAll('.sa-ult__sheet')).toHaveLength(2);
    expect(layer.querySelector('.sa-ult')?.getAttribute('data-ultimate')).toBe('vell');
  });

  it('gives each sheet its own frame count and anchor', () => {
    const { container } = render(<UltimateLayer shots={[shot({ heroId: 'tide' })]} />);
    const byPhase = Object.fromEntries(sheets(container).map((sheet) => [sheet.getAttribute('data-phase'), sheet]));
    expect(ULTIMATE_PHASES.map((phase) => prop(byPhase[phase], '--sa-ult-n'))).toEqual(['8', '6', '12', '10', '8']);
    expect(prop(byPhase.launch, '--sa-ult-ax')).toBe('0.79');
    expect(prop(byPhase.impact, '--sa-ult-ay')).toBe('0.63');
    expect(prop(byPhase.charge, '--sa-ult-ax')).toBe('0.5');
  });

  it('times every phase from the table: delays are cumulative, durations equal the table, the flight loops at 24 fps', () => {
    const { container } = render(<UltimateLayer shots={[shot()]} />);
    const [charge, launch, flight, impact, dissipate] = sheets(container);
    expect([charge, launch, flight, impact, dissipate].map((sheet) => prop(sheet, '--sa-ult-delay'))).toEqual(['0ms', '300ms', '450ms', '950ms', '1300ms']);
    expect([charge, launch, flight, impact, dissipate].map((sheet) => prop(sheet, '--sa-ult-dur'))).toEqual(['300ms', '150ms', '500ms', '350ms', '300ms']);
    expect(prop(charge, '--sa-ult-frame-ms')).toBe('300ms');
    expect(prop(charge, '--sa-ult-loops')).toBe('1');
    expect(prop(flight, '--sa-ult-frame-ms')).toBe('500ms');
    expect(prop(flight, '--sa-ult-loops')).toBe('infinite');
    const bur = render(<UltimateLayer shots={[shot({ heroId: 'bur' })]} />);
    expect(prop(sheets(bur.container)[2], '--sa-ult-dur')).toBe('620ms');
    expect(prop(sheets(bur.container)[2], '--sa-ult-frame-ms')).toBe('500ms');
  });

  it('shifts every delay by the same elapsed time, so a late render still lines up with the exchange clock', () => {
    const { container } = render(<UltimateLayer shots={[shot({ elapsedMs: 37 })]} />);
    const delays = sheets(container).map((sheet) => Number.parseFloat(prop(sheet, '--sa-ult-delay') ?? ''));
    expect(delays).toEqual([-37, 263, 413, 913, 1263]);
    expect(prop(container.querySelector<HTMLElement>('.sa-ult__mover')?.parentElement, '--sa-ult-travel-delay')).toBe('413ms');
  });

  it('measures from the planner start time when the layer mounts, not when the snapshot was taken, and then never moves', () => {
    const late = shot({ startMs: Date.now() - 90, elapsedMs: 40 });
    const { container, rerender } = render(<UltimateLayer shots={[late]} />);
    const delays = () => sheets(container).map((sheet) => Number.parseFloat(prop(sheet, '--sa-ult-delay') ?? ''));
    expect(delays()).toEqual([-90, 210, 360, 860, 1210]);
    vi.setSystemTime(Date.now() + 500);
    rerender(<UltimateLayer shots={[{ ...late }]} />);
    expect(delays()).toEqual([-90, 210, 360, 860, 1210]);
    expect(prop(container.querySelector<HTMLElement>('.sa-ult'), '--sa-ult-travel-delay')).toBe('360ms');
  });

  it('carries the real source-to-target vector, sized from the frame width, and uses the strike layer arithmetic', () => {
    const { container } = render(<UltimateLayer shots={[shot({ framePx: 140.5 })]} />);
    const ult = container.querySelector<HTMLElement>('.sa-ult');
    const { dx, dy } = engagementVector(geometry);
    expect(prop(ult, '--sa-ult-dx')).toBe(`${dx.toFixed(1)}px`);
    expect(prop(ult, '--sa-ult-dy')).toBe(`${dy.toFixed(1)}px`);
    expect(prop(ult, '--sa-ult-w')).toBe('140.50px');
    expect(ult?.style.left).toBe('20%');
    expect(ult?.style.top).toBe('50%');
    expect(prop(ult, '--sa-ult-flip')).toBe('1');
    expect(prop(ult, '--sa-ult-easing')).toBe('cubic-bezier(0.4, 0, 0.2, 1)');
    expect(prop(ult, '--sa-ult-travel-ms')).toBe('500ms');
  });

  it('mirrors a shot whose target stands to the left and turns it to the true angle', () => {
    const left = { ...geometry, from: { x: 0.6, y: 0.2 }, to: { x: 0.2, y: 0.5 } };
    const { container } = render(<UltimateLayer shots={[shot({ geometry: left })]} />);
    const ult = container.querySelector<HTMLElement>('.sa-ult');
    const { dx, dy } = engagementVector(left);
    expect(dx).toBeLessThan(0);
    expect(prop(ult, '--sa-ult-flip')).toBe('-1');
    expect(Number.parseFloat(prop(ult, '--sa-ult-angle') ?? '')).toBeCloseTo(projectileAim(dx, dy).angleDeg, 1);
    expect(Number.parseFloat(prop(ult, '--sa-ult-angle') ?? '')).toBeLessThan(0);
  });

  it('draws nothing for no shots and for a hero with no Ultimate row, and one group per shot', () => {
    expect(render(<UltimateLayer shots={[]} />).container.querySelectorAll('.sa-ult')).toHaveLength(0);
    expect(render(<UltimateLayer shots={[shot({ heroId: 'newcomer' })]} />).container.querySelectorAll('.sa-ult')).toHaveLength(0);
    expect(render(<UltimateLayer shots={[shot(), shot({ key: 'b:2', heroId: 'bur' })]} />).container.querySelectorAll('.sa-ult')).toHaveLength(2);
  });

  const settleAll = async () => {
    await act(async () => {
      for (const settle of sheetsOf.settle.splice(0)) settle();
      await Promise.resolve();
    });
  };

  const byPhase = (container: HTMLElement) => Object.fromEntries(sheets(container).map((sheet) => [sheet.getAttribute('data-phase') as string, sheet]));
  const windowEvent = (sheet: HTMLElement | undefined, kind: 'animationStart' | 'animationEnd', animationName = 'sa-arena-ult-window') =>
    act(() => {
      // jsdom has no AnimationEvent, so React listens for the WebKit-prefixed name there.
      const event = new Event(kind === 'animationStart' ? 'webkitAnimationStart' : 'webkitAnimationEnd', { bubbles: true });
      Object.defineProperty(event, 'animationName', { value: animationName });
      sheet?.dispatchEvent(event);
    });

  it('decodes a sheet when the phase before it starts, draws it from its own copy, and frees it when its window ends', async () => {
    sheetsOf.ready = true;
    const { container, unmount } = render(<UltimateLayer shots={[shot({ heroId: 'tide' })]} />);
    const phase = byPhase(container);
    expect(sheetsOf.requested).toEqual(['tide-charge', 'tide-launch']);
    expect(container.querySelectorAll('canvas')).toHaveLength(0);
    await settleAll();
    const charge = phase.charge?.querySelector('canvas');
    expect(charge?.width).toBe(6144);
    expect(charge?.height).toBe(384);
    expect(phase.launch?.querySelector('canvas')).not.toBeNull();
    expect(shown.map((entry) => (entry.bitmap as { sheet: string }).sheet)).toEqual(['tide-charge', 'tide-launch']);

    windowEvent(phase.launch, 'animationStart');
    expect(sheetsOf.requested).toEqual(['tide-charge', 'tide-launch', 'tide-flight']);
    windowEvent(phase.charge, 'animationEnd');
    expect(shown[shown.length - 1]).toEqual({ canvas: charge, bitmap: null });
    expect([charge?.width, charge?.height, charge?.parentElement]).toEqual([0, 0, null]);

    windowEvent(phase.charge, 'animationStart', 'sa-arena-ult-frames');
    windowEvent(phase.flight, 'animationStart', 'sa-arena-ult-window-fade');
    expect(sheetsOf.requested).toEqual(['tide-charge', 'tide-launch', 'tide-flight', 'tide-impact']);
    await settleAll();
    const flight = phase.flight?.querySelector('canvas');
    flight?.dispatchEvent(new Event('animationend', { bubbles: true }));
    expect(flight?.parentElement).toBe(phase.flight);
    unmount();
    expect(container.querySelectorAll('canvas')).toHaveLength(0);
    expect(closed).toEqual([]);
  });

  it('starts a canvas that arrives late as far into its frames as the time since the sheet mounted', async () => {
    sheetsOf.ready = true;
    const now = vi.spyOn(performance, 'now').mockReturnValue(1_000);
    const { container } = render(<UltimateLayer shots={[shot({ elapsedMs: 37 })]} />);
    now.mockReturnValue(1_012);
    await settleAll();
    const phase = byPhase(container);
    expect(phase.charge?.querySelector('canvas')?.style.getPropertyValue('--sa-ult-delay')).toBe('-49ms');
    expect(phase.launch?.querySelector('canvas')?.style.getPropertyValue('--sa-ult-delay')).toBe('251ms');
  });

  it('on a late mount decodes only the phase under way and the next one, never a phase that is over', async () => {
    sheetsOf.ready = true;
    render(<UltimateLayer shots={[shot({ elapsedMs: 1_000 })]} />);
    expect(sheetsOf.requested).toEqual(['vell-impact', 'vell-dissipate']);
  });

  it('closes a copy that is decoded after its Ultimate has ended, and draws nothing for it', async () => {
    sheetsOf.ready = true;
    const { container, unmount } = render(<UltimateLayer shots={[shot()]} />);
    unmount();
    await settleAll();
    expect(closed).toHaveLength(2);
    expect(shown).toEqual([]);
    expect(container.querySelectorAll('canvas')).toHaveLength(0);
  });

  it('leaves the sheets empty when the hero is not ready or its sheet does not decode', async () => {
    const { container } = render(<UltimateLayer shots={[shot()]} />);
    expect(sheetsOf.requested).toEqual([]);
    expect(container.querySelectorAll('canvas')).toHaveLength(0);
    expect(sheets(container)).toHaveLength(5);
  });

  it('marks every playing hero as in use so the loader does not drop its sheets', () => {
    render(<UltimateLayer shots={[shot(), shot({ key: 'b:2', heroId: 'bur' })]} />);
    expect(touched).toEqual(['vell', 'bur']);
  });
});

describe('ultimateShotsOf', () => {
  const snapshot: ExchangeSnapshot = {
    ...EMPTY_SNAPSHOT,
    ultimates: new Map([
      ['a', { exchangeId: 1, workId: 'w1', startMs: 1_988, elapsedMs: 12 }],
      ['b', { exchangeId: 2, workId: 'w2', startMs: 0, elapsedMs: 0 }],
      ['c', { exchangeId: 3, workId: 'w9', startMs: 0, elapsedMs: 0 }],
      ['d', { exchangeId: 4, workId: 'w1', startMs: 0, elapsedMs: 0 }],
      ['e', { exchangeId: 5, workId: 'w1', startMs: 0, elapsedMs: 0 }],
    ]),
  };
  const heroIds = new Map([['a', 'vell'], ['b', 'bur'], ['c', 'vell'], ['e', 'newcomer']]);
  const spots = new Map([['a', { x: 0.1, y: 0.2 }], ['b', { x: 0.3, y: 0.4 }], ['c', { x: 0.5, y: 0.5 }], ['d', { x: 0.6, y: 0.6 }], ['e', { x: 0.7, y: 0.7 }]]);
  const enemies = new Map([['w1', { x: 0.9, y: 0.9 }], ['w2', { x: 0.8, y: 0.1 }]]);

  it('builds a shot per playing Ultimate, and skips a hero, a target or a hero id it cannot place', () => {
    const shots = ultimateShotsOf(snapshot, (id) => heroIds.get(id) ?? null, (id) => spots.get(id), (id) => enemies.get(id), { width: 800, height: 450 }, 132);
    expect(shots.map((entry) => entry.key)).toEqual(['a:1', 'b:2']);
    expect(shots[0]).toMatchObject({ heroId: 'vell', framePx: 132, startMs: 1_988, elapsedMs: 12, geometry: { from: { x: 0.1, y: 0.2 }, to: { x: 0.9, y: 0.9 }, stageWidth: 800, stageHeight: 450 } });
    expect(ultimateShotsOf(EMPTY_SNAPSHOT, () => 'vell', () => ({ x: 0, y: 0 }), () => ({ x: 1, y: 1 }), { width: 1, height: 1 }, 1)).toEqual([]);
  });
});
