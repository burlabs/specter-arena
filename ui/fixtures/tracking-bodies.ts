// SPECTER-FIXTURE-ONLY: the FIXTURE tracking routes (FP-70) for the preview harness and unit tests; never imported by ui/src.
import type { TrackingItemV1, TrackingV1 } from '../src/contracts/types.ts';
import { appApiPath } from '../src/host/paths.ts';
import { hiddenBots, rosterBody } from './monitoring-bodies.ts';

const TRACKING_PATH = appApiPath('/tracking');
const CHANGE = new RegExp(`^${appApiPath('/roster/')}([^/]+)/(untrack|track)$`);
const NOW_MS = 1_760_000_400_000;

/** `none` (the default) lists nothing. `mixed` has one bot gone from Crew, one untracked and one that is both. */
export const TRACKING_SCENARIO_NAMES = ['none', 'mixed', 'unsupported', 'failing', 'refusing'] as const;
export type TrackingScenarioName = (typeof TRACKING_SCENARIO_NAMES)[number];

let override: TrackingScenarioName | null = null;
let changed: Map<string, TrackingItemV1 | null> = new Map();
let clock = NOW_MS;

/** Unit-test seam. Every call also forgets the changes made so far. */
export function setTrackingScenario(name: TrackingScenarioName | null): void {
  override = name;
  changed = new Map();
  hiddenBots.clear();
  clock = NOW_MS;
}

const isScenario = (value: string | null): value is TrackingScenarioName => TRACKING_SCENARIO_NAMES.some((name) => name === value);

function active(): TrackingScenarioName {
  if (override !== null) return override;
  const requested = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('tracking');
  return isScenario(requested) ? requested : 'none';
}

const idOf = (n: number): string => `bnd_${'b'.repeat(20)}${n.toString(16).padStart(4, '0')}`;
const item = (bindingId: string, displayName: string | null, tracked: boolean, goneFromCrew: boolean, ago: number): TrackingItemV1 => ({ bindingId, displayName, tracked, sinceMs: NOW_MS - ago * 60_000, goneFromCrew });

const MIXED: readonly TrackingItemV1[] = [
  item(idOf(1), 'Gale', true, true, 42),
  item(idOf(2), 'Harrow', false, false, 1_500),
  item(idOf(3), '<b>Isolde</b>', false, true, 4_300),
];

export function trackingBody(): TrackingV1 {
  const start = active() === 'mixed' ? MIXED : [];
  const items = [...start.map((entry) => (changed.has(entry.bindingId) ? (changed.get(entry.bindingId) ?? null) : entry)), ...[...changed].filter(([id]) => !start.some((entry) => entry.bindingId === id)).map(([, entry]) => entry)];
  return { contractVersion: 1, asOfMs: clock, truncated: false, items: items.filter((entry): entry is TrackingItemV1 => entry !== null) };
}

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const refuse = (error: string, status: number): Response => json({ contractVersion: 1, error }, status);

export function trackingResponse(pathname: string, method: 'GET' | 'POST'): Promise<Response> | undefined {
  const change = CHANGE.exec(pathname);
  if (pathname !== TRACKING_PATH && change === null) return undefined;
  const scenario = active();
  if (scenario === 'unsupported') return Promise.resolve(refuse('not_found', 404));
  if (scenario === 'failing') return Promise.resolve(refuse('store_unavailable', 503));
  if (change !== null) {
    if (method !== 'POST') return Promise.resolve(refuse('method_not_allowed', 405));
    if (scenario === 'refusing') return Promise.resolve(refuse('store_unavailable', 503));
    clock += 1;
    const bindingId = decodeURIComponent(change[1] ?? '');
    const known = trackingBody().items.find((entry) => entry.bindingId === bindingId);
    if (change[2] === 'track') hiddenBots.delete(bindingId);
    else hiddenBots.add(bindingId);
    if (change[2] === 'untrack') changed.set(bindingId, { bindingId, displayName: known?.displayName ?? rosterBody('default').items.find((bot) => bot.bindingId === bindingId)?.displayName ?? null, tracked: false, sinceMs: clock, goneFromCrew: known?.goneFromCrew ?? false });
    else changed.set(bindingId, known?.goneFromCrew === true ? { ...known, tracked: true } : null);
  }
  return Promise.resolve(json(trackingBody()));
}
