import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import type { ExchangeSnapshot } from './exchangePlanner';
import { engagementVector } from './StrikeLayer';
import type { StrikeGeometry } from './StrikeLayer';
import { ULTIMATE_BASE_URL, touchUltimate } from './ultimateAssets';
import { ULTIMATE_ANCHOR, ULTIMATE_FLIGHT_FPS, ULTIMATE_PHASE_FRAMES, ultimateSheetUrl } from './ultimateManifest';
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

function Sheet({ heroId, phase, span, elapsedMs, baseUrl }: { heroId: string; phase: UltimatePhase; span: PhaseWindow; elapsedMs: number; baseUrl: string }) {
  const [anchorX, anchorY] = ULTIMATE_ANCHOR[phase];
  const frames = ULTIMATE_PHASE_FRAMES[phase];
  const looping = phase === 'flight';
  const style = {
    '--sa-ult-url': `url("${ultimateSheetUrl(baseUrl, heroId, phase)}")`,
    '--sa-ult-n': frames,
    '--sa-ult-ax': anchorX,
    '--sa-ult-ay': anchorY,
    '--sa-ult-delay': ms(span.startMs - elapsedMs),
    '--sa-ult-dur': ms(span.durationMs),
    '--sa-ult-frame-ms': looping ? ms((frames / ULTIMATE_FLIGHT_FPS) * 1_000) : ms(span.durationMs),
    '--sa-ult-loops': looping ? 'infinite' : 1,
  } as CSSProperties;
  return <i className={`sa-ult__sheet sa-ult__sheet--${phase}`} data-phase={phase} style={style} />;
}

function UltimateShotView({ shot, timing, baseUrl }: { shot: UltimateShot; timing: UltimateTiming; baseUrl: string }) {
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
  const sheet = (phase: UltimatePhase) => <Sheet heroId={shot.heroId} phase={phase} span={windows[phase]} elapsedMs={elapsedMs} baseUrl={baseUrl} />;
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
export function UltimateLayer({ shots, baseUrl = ULTIMATE_BASE_URL }: { shots: readonly UltimateShot[]; baseUrl?: string }) {
  useEffect(() => {
    for (const shot of shots) touchUltimate(shot.heroId);
  }, [shots]);
  return (
    <div className="sa-ult-layer" aria-hidden="true">
      {shots.map((shot) => {
        const timing = ultimateTimingOf(shot.heroId);
        return timing === null ? null : <UltimateShotView key={shot.key} shot={shot} timing={timing} baseUrl={baseUrl} />;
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
