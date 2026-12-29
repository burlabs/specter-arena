// SPECTER-SPIKE-ONLY: Three.js compatibility spike (FP-38).
export type StepState = 'pending' | 'ok' | 'failed';
export type SpikeStep = { state: StepState; detail: string };

export type SpikeFrameStats = { frames: number; avgFrameMs: number | null; maxFrameMs: number | null; avgRenderMs: number | null };

export type SpikeReport = {
  three: string;
  webgl2: boolean | null;
  renderer: string | null;
  fallback: string | null;
  texture: SpikeStep;
  model: SpikeStep;
  directGlb: SpikeStep;
  csp: SpikeStep[];
  violations: string[];
  frame: SpikeFrameStats;
  selected: string | null;
  userAgent: string;
};

const pending = (detail: string): SpikeStep => ({ state: 'pending', detail });

export function initialReport(three: string): SpikeReport {
  return {
    three,
    webgl2: null,
    renderer: null,
    fallback: null,
    texture: pending('not started'),
    model: pending('not started'),
    directGlb: pending('not started'),
    csp: [],
    violations: [],
    frame: { frames: 0, avgFrameMs: null, maxFrameMs: null, avgRenderMs: null },
    selected: null,
    userAgent: typeof navigator === 'undefined' ? '' : navigator.userAgent,
  };
}

export type ReportPatch = (change: (previous: SpikeReport) => SpikeReport) => void;

export const MAX_VIOLATIONS = 20;
