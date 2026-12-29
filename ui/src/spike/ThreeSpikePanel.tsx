// SPECTER-SPIKE-ONLY: developer panel for the Three.js compatibility spike (FP-38).
import { Component, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import css from './spike.css?inline';
import { startSpike, THREE_VERSION } from './spikeRenderer.ts';
import type { SpikeHandle } from './spikeRenderer.ts';
import { markersOfFrame, SPIKE_MARKER } from './spikeScene.ts';
import { useSceneFrame } from './useSceneFrame.ts';
import { initialReport } from './spikeReport.ts';
import type { SpikeReport } from './spikeReport.ts';

function useSpikeStyle(): void {
  useLayoutEffect(() => {
    const element = document.createElement('style');
    element.setAttribute('data-specter-arena-spike', '');
    element.textContent = css;
    document.head.appendChild(element);
    return () => element.remove();
  }, []);
}

const reducedMotion = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const step = (label: string, value: { state: string; detail: string }) => `${label}: ${value.state}, ${value.detail}`;

function Readout({ report }: { report: SpikeReport }) {
  const rows: [string, string][] = [
    ['three', report.three],
    ['WebGL2', report.webgl2 === null ? 'unknown' : report.webgl2 ? 'yes' : 'no'],
    ['renderer', report.renderer ?? 'none'],
    ['canvas', report.fallback ?? 'running'],
    ['texture', step('strip', report.texture)],
    ['model', step('test-fixture.glb.json', report.model)],
    ['direct .glb', step('test-fixture.glb (403 expected)', report.directGlb)],
    ['CSP probes', report.csp.length === 0 ? 'none yet' : report.csp.map((probe) => `${probe.state}: ${probe.detail}`).join('; ')],
    ['CSP violations', report.violations.length === 0 ? 'none' : report.violations.join('; ')],
    [
      'frame time',
      `${report.frame.frames} frames, interval avg ${report.frame.avgFrameMs?.toFixed(2) ?? 'n/a'} ms, max ${report.frame.maxFrameMs?.toFixed(2) ?? 'n/a'} ms, render avg ${report.frame.avgRenderMs?.toFixed(2) ?? 'n/a'} ms`,
    ],
    ['selected', report.selected ?? 'none'],
    ['user agent', report.userAgent],
  ];
  return (
    <dl className="specter-arena-spike-readout" data-testid="spike-readout">
      {rows.map(([name, value]) => (
        <div key={name} className="specter-arena-spike-row">
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

type BoundaryState = { error: string | null };

/** A canvas failure shows one line here and never takes down the page around the panel. */
export class SpikeBoundary extends Component<{ children: ReactNode }, BoundaryState> {
  override state: BoundaryState = { error: null };
  static getDerivedStateFromError(error: unknown): BoundaryState {
    return { error: error instanceof Error ? error.message : String(error) };
  }
  override render() {
    return this.state.error === null ? this.props.children : <p role="alert">Three.js spike failed: {this.state.error}</p>;
  }
}

function SpikeStage() {
  useSpikeStyle();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<SpikeHandle | null>(null);
  const [report, setReport] = useState<SpikeReport>(() => initialReport(THREE_VERSION));
  const frame = useSceneFrame();
  const frameRef = useRef(frame);
  frameRef.current = frame;

  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (canvas === null || stage === null) return undefined;
    const handle = startSpike({
      canvas,
      container: stage,
      frame: frameRef.current,
      onSelect: () => undefined,
      patch: (change) => setReport(change),
      reducedMotion: reducedMotion(),
    });
    handleRef.current = handle;
    return () => {
      handleRef.current = null;
      handle.dispose();
    };
  }, []);

  useEffect(() => {
    handleRef.current?.setFrame(frame);
  }, [frame]);

  return (
    <section className="specter-arena-spike-root" data-specter-spike={SPIKE_MARKER} aria-label="Three.js spike (developer only)">
      <p className="specter-arena-spike-banner">TEST FIXTURE: Three.js spike. Developer panel, not a feature. The model is generated from primitives and is not an approved asset.</p>
      <div className="specter-arena-spike-stage" ref={stageRef}>
        <canvas className="specter-arena-spike-canvas" ref={canvasRef} role="img" aria-label="Three.js test scene: a ground plane, one selectable cube for each Bot and task the Arena shows, a cone and a test model. Pointer selection only; use the buttons below for the keyboard." />
      </div>
      <div className="specter-arena-spike-picks">
        {markersOfFrame(frame).map((entity) => (
          <button key={entity.id} type="button" onClick={() => handleRef.current?.select(entity.id)}>
            Select {entity.id}
          </button>
        ))}
        <button type="button" onClick={() => handleRef.current?.select(null)}>
          Clear selection
        </button>
      </div>
      <Readout report={report} />
    </section>
  );
}

export function ThreeSpikePanel() {
  return (
    <SpikeBoundary>
      <SpikeStage />
    </SpikeBoundary>
  );
}
