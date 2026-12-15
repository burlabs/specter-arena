// SPECTER-SPIKE-ONLY: Three.js compatibility spike (FP-38).
export type SpikeEntity = { bindingId: string; x: number; z: number };
export type OnSelect = (bindingId: string | null) => void;

/** TEST DATA for the T05 seam stub: two fixed fake entities, never live scene data. */
export const SPIKE_ENTITIES: readonly SpikeEntity[] = [
  { bindingId: 'spike-test-a', x: -1.4, z: 0.6 },
  { bindingId: 'spike-test-b', x: 1.4, z: 0.9 },
];

/** Printed into the built panel so a spike bundle is recognisable (comments do not survive minification) and `check:fixtures` can refuse it. */
export const SPIKE_MARKER = 'SPECTER-SPIKE-ONLY';
export const SPIKE_FLAG_KEY = 'specter-arena:three-spike:v1';

export function parseSpikeFlag(raw: string | null): boolean {
  if (raw === null) return false;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return false;
    const { v, on } = value as { v?: unknown; on?: unknown };
    return v === 1 && on === true;
  } catch {
    return false;
  }
}

export function readSpikeFlag(): boolean {
  try {
    return parseSpikeFlag(window.localStorage.getItem(SPIKE_FLAG_KEY));
  } catch {
    return false;
  }
}
