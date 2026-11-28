import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { AnimationEvent, CSSProperties, RefObject } from 'react';
import type { ExchangeSnapshot } from './exchangePlanner';
import { engagementVector } from './StrikeLayer';
import type { StrikeGeometry } from './StrikeLayer';
import { touchUltimate, ultimateBitmapOf } from './ultimateAssets';
import { ULTIMATE_ANCHOR, ULTIMATE_FLIGHT_FPS, ULTIMATE_PHASES, ULTIMATE_PHASE_FRAMES } from './ultimateManifest';
import type { UltimatePhase } from './ultimateManifest';
import { ultimateImpactMs, ultimateTimingOf } from './ultimateTiming';
import type { UltimatePhases, UltimateTiming } from './ultimateTiming';

/** One Ultimate that is playing: where its caster and target stand, how wide a frame is drawn, and how far into it the exchange already is. */
export interface UltimateShot {
  key: string;
  heroId: string;
  geometry: StrikeGeometry;
  /** The drawn width of one frame in pixels; its height is three quarters of it. */
  framePx: number;
  /** When the exchange started on the planner clock (`Date.now()`), and how far into it the snapshot was taken. */
  startMs: number;
  elapsedMs: number;
}

export interface PhaseWindow {
  /** Milliseconds from the start of the exchange to the start of the phase. */
  startMs: number;
  durationMs: number;
}

/** The window each phase is drawn in, from the start of the exchange. They follow one another with no gap. */
export function phaseWindows(timing: UltimatePhases): Readonly<Record<UltimatePhase, PhaseWindow>> {
  const launchAt = timing.charge;
  const flightAt = launchAt + timing.launch;
  const impactAt = ultimateImpactMs(timing);
  return {
    charge: { startMs: 0, durationMs: timing.charge },
    launch: { startMs: launchAt, durationMs: timing.launch },
    flight: { startMs: flightAt, durationMs: timing.flight },
    impact: { startMs: impactAt, durationMs: timing.impact },
    dissipate: { startMs: impactAt + timing.impact, durationMs: timing.dissipate },
  };
}

/** The direction an Ultimate points: mirrored when its target stands to the left, and turned to the true angle of the line. */
export function projectileAim(dx: number, dy: number): { flip: 1 | -1; angleDeg: number } {
  const flip = dx < 0 ? -1 : 1;
  return { flip, angleDeg: flip * ((Math.atan2(dy, Math.abs(dx)) * 180) / Math.PI) };
}

const ms = (value: number): string => `${Math.round(value * 10) / 10}ms`;

/**
 * Draws one sheet from a decoded copy made for this Ultimate only, in a canvas that is emptied as soon as `active` ends, so the
 * pixels are freed with it. The copy arrives a few milliseconds after it is asked for; the canvas's frame clock is shifted back
 * by the time since the sheet mounted, so the frames stay on the exchange clock.
 */
function useSheetCanvas(box: RefObject<HTMLElement | null>, heroId: string, phase: UltimatePhase, frameDelayMs: number, active: boolean) {
  const [mountedAt] = useState(() => performance.now());
  const delay = useRef(frameDelayMs);
  useLayoutEffect(() => {
    const host = box.current;
    const pending = active ? ultimateBitmapOf(heroId, phase) : null;
    if (host === null || pending === null) return;
    let live = true;
    let canvas: HTMLCanvasElement | null = null;
    void pending.then(
      (bitmap) => {
        const drawn = document.createElement('canvas');
        const context = live ? drawn.getContext('bitmaprenderer') : null;
        if (context === null) {
          bitmap.close();
          return;
        }
        drawn.width = bitmap.width;
        drawn.height = bitmap.height;
        context.transferFromImageBitmap(bitmap);
        drawn.style.setProperty('--sa-ult-delay', ms(delay.current - (performance.now() - mountedAt)));
        host.appendChild(drawn);
        canvas = drawn;
      },
      () => undefined,
    );
    return () => {
      live = false;
      if (canvas === null) return;
      canvas.getContext('bitmaprenderer')?.transferFromImageBitmap(null);
      canvas.width = 0;
      canvas.height = 0;
      canvas.remove();
    };
  }, [box, heroId, phase, active, mountedAt]);
}

const isWindow = (event: AnimationEvent<HTMLElement>) => event.target === event.currentTarget && event.animationName.startsWith('sa-arena-ult-window');

/**
 * One phase's sheet. Its pixels are decoded only from the moment the phase before it starts, which leaves that whole phase to
 * decode in, and are freed when its own window ends, so an Ultimate holds two sheets at a time rather than five. Both moments are
 * read from the sheet windows' own CSS animations, which run on the exchange clock.
 */
function Sheet({ heroId, phase, span, elapsedMs, wanted, onStart }: { heroId: string; phase: UltimatePhase; span: PhaseWindow; elapsedMs: number; wanted: boolean; onStart: () => void }) {
  const box = useRef<HTMLElement>(null);
  const [ended, setEnded] = useState(() => span.startMs + span.durationMs <= elapsedMs);
  useSheetCanvas(box, heroId, phase, span.startMs - elapsedMs, wanted && !ended);
  const [anchorX, anchorY] = ULTIMATE_ANCHOR[phase];
  const frames = ULTIMATE_PHASE_FRAMES[phase];
  const looping = phase === 'flight';
  const style = {
    '--sa-ult-n': frames,
    '--sa-ult-ax': anchorX,
    '--sa-ult-ay': anchorY,
    '--sa-ult-delay': ms(span.startMs - elapsedMs),
    '--sa-ult-dur': ms(span.durationMs),
    '--sa-ult-frame-ms': looping ? ms((frames / ULTIMATE_FLIGHT_FPS) * 1_000) : ms(span.durationMs),
    '--sa-ult-loops': looping ? 'infinite' : 1,
  } as CSSProperties;
  return (
    <i
      ref={box}
      className={`sa-ult__sheet sa-ult__sheet--${phase}`}
      data-phase={phase}
      style={style}
      onAnimationStart={(event) => {
        if (isWindow(event)) onStart();
      }}
      onAnimationEnd={(event) => {
        if (isWindow(event)) setEnded(true);
      }}
    />
  );
}

/** The index of the last phase that has started at `elapsedMs`. */
const startedPhase = (windows: Readonly<Record<UltimatePhase, PhaseWindow>>, elapsedMs: number): number =>
  Math.max(0, ULTIMATE_PHASES.filter((phase) => windows[phase].startMs <= elapsedMs).length - 1);

function UltimateShotView({ shot, timing }: { shot: UltimateShot; timing: UltimateTiming }) {
  // The layer starts its animations when it mounts, which can be a while after the snapshot was taken on a busy page. Measuring
  // from the planner's start time at mount keeps every phase, and so the impact, on the exchange clock. It is fixed at mount so a
  // re-render never moves a running animation.
  const [elapsedMs] = useState(() => Math.max(shot.elapsedMs, Date.now() - shot.startMs));
  const { from } = shot.geometry;
  const { dx, dy } = engagementVector(shot.geometry);
  const aim = projectileAim(dx, dy);
  const windows = phaseWindows(timing);
  const style = {
    left: `${from.x * 100}%`,
    top: `${from.y * 100}%`,
    '--sa-ult-w': `${shot.framePx.toFixed(2)}px`,
    '--sa-ult-dx': `${dx.toFixed(1)}px`,
    '--sa-ult-dy': `${dy.toFixed(1)}px`,
    '--sa-ult-angle': `${aim.angleDeg.toFixed(1)}deg`,
    '--sa-ult-flip': aim.flip,
    '--sa-ult-travel-ms': ms(windows.flight.durationMs),
    '--sa-ult-travel-delay': ms(windows.flight.startMs - elapsedMs),
    '--sa-ult-easing': timing.easing,
  } as CSSProperties;
  const [started, setStarted] = useState(() => startedPhase(windows, elapsedMs));
  const sheet = (phase: UltimatePhase) => {
    const index = ULTIMATE_PHASES.indexOf(phase);
    return <Sheet heroId={shot.heroId} phase={phase} span={windows[phase]} elapsedMs={elapsedMs} wanted={index <= started + 1} onStart={() => setStarted((current) => Math.max(current, index))} />;
  };
  return (
    <span className="sa-ult" data-ultimate={shot.heroId} style={style}>
      {sheet('charge')}
      <span className="sa-ult__mover">
        {sheet('launch')}
        {sheet('flight')}
      </span>
      <span className="sa-ult__target">
        {sheet('impact')}
        {sheet('dissipate')}
      </span>
    </span>
  );
}

/**
 * The five-phase sprite projectile of each playing Ultimate. It is drawn from the snapshot only, so it exists exactly while
 * the exchange plays and unmounts in the same render that drops it. It carries no text, no number and no bar, takes no
 * pointer events, and is hidden from assistive technology.
 */
export function UltimateLayer({ shots }: { shots: readonly UltimateShot[] }) {
  useEffect(() => {
    for (const shot of shots) touchUltimate(shot.heroId);
  }, [shots]);
  return (
    <div className="sa-ult-layer" aria-hidden="true">
      {shots.map((shot) => {
        const timing = ultimateTimingOf(shot.heroId);
        return timing === null ? null : <UltimateShotView key={shot.key} shot={shot} timing={timing} />;
      })}
    </div>
  );
}

/** The Ultimates to draw for a snapshot, with a position for both ends; a hero or enemy with no placement draws none. */
export function ultimateShotsOf(
  snapshot: ExchangeSnapshot,
  heroIdOf: (bindingId: string) => string | null,
  from: (bindingId: string) => { x: number; y: number } | undefined,
  to: (workId: string) => { x: number; y: number } | undefined,
  stage: { width: number; height: number },
  framePx: number,
): UltimateShot[] {
  const shots: UltimateShot[] = [];
  for (const [bindingId, view] of snapshot.ultimates) {
    const heroId = heroIdOf(bindingId);
    const a = from(bindingId);
    const b = to(view.workId);
    if (heroId === null || a === undefined || b === undefined || ultimateTimingOf(heroId) === null) continue;
    shots.push({ key: `${bindingId}:${view.exchangeId}`, heroId, geometry: { from: a, to: b, stageWidth: stage.width, stageHeight: stage.height }, framePx, startMs: view.startMs, elapsedMs: view.elapsedMs });
  }
  return shots;
}
