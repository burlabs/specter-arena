// SPECTER-FIXTURE-ONLY: the FIXTURE `GET /api/warbands` (FP-69) for the preview harness and unit tests; never imported by ui/src.
import type { WarbandMemberV1, WarbandStateV1, WarbandsV1 } from '../src/contracts/types.ts';
import { appApiPath } from '../src/host/paths.ts';
import { hiddenBots } from './monitoring-bodies.ts';

const WARBANDS_PATH = appApiPath('/warbands');
const MIN = 60_000;

/** `none` answers no helper (the default, so every existing Arena test sees an empty, valid body). `ended` is `three` after its first helper left. */
export const WARBAND_SCENARIO_NAMES = ['none', 'one', 'three', 'ended', 'crowd', 'unsupported', 'failing'] as const;
export type WarbandScenarioName = (typeof WARBAND_SCENARIO_NAMES)[number];

let override: WarbandScenarioName | null = null;
let clockOverride: number | null = null;

/** Unit-test seam: the scenario, and optionally the store clock the body reports. Null clears both. */
export function setWarbandScenario(name: WarbandScenarioName | null, asOfMs: number | null = null): void {
  override = name;
  clockOverride = asOfMs;
}

const isWarbandScenario = (value: string | null): value is WarbandScenarioName => WARBAND_SCENARIO_NAMES.some((name) => name === value);

/** The test override, else `?warbands=` on the page URL, else `none`. */
export function activeWarbandScenario(): WarbandScenarioName {
  if (override !== null) return override;
  const requested = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('warbands');
  return isWarbandScenario(requested) ? requested : 'none';
}

const hex = (n: number, width: number): string => n.toString(16).padStart(width, '0');

/** The same Bot ids the roster fixture gives: 1 Atlas, 2 Brindle, and so on. */
export function memberOf(n: number, bot: number, state: WarbandStateV1, sinceMs: number | null = null): WarbandMemberV1 {
  return { contractVersion: 1, memberId: `att_${'d'.repeat(20)}${hex(n, 4)}`, bindingId: `bnd_${'a'.repeat(20)}${hex(bot, 4)}`, state, sinceMs };
}

export function warbandsBody(name: WarbandScenarioName, asOfMs: number): WarbandsV1 {
  const three = [memberOf(1, 1, 'working'), memberOf(2, 1, 'resting', asOfMs - 6 * MIN), memberOf(3, 1, 'working')];
  const crowd: WarbandStateV1[] = ['resting', 'working', 'unknown', 'working', 'waiting', 'resting', 'working', 'resting'];
  const items =
    name === 'one'
      ? [memberOf(1, 1, 'working')]
      : name === 'three'
        ? three
        : name === 'ended'
          ? three.slice(1)
          : name === 'crowd'
            ? [...crowd.map((state, i) => memberOf(i + 1, 1, state, state === 'resting' ? asOfMs - (i + 1) * MIN : state === 'waiting' ? asOfMs - 2 * MIN : null)), ...three.map((member, i) => memberOf(i + 20, 2, member.state, member.sinceMs)), memberOf(23, 2, 'waiting', asOfMs - 2 * MIN)]
            : [];
  return { contractVersion: 1, asOfMs, items, truncated: false };
}

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** Null for any path that is not the warbands route. */
export function warbandResponse(pathname: string, method: 'GET' | 'POST'): Promise<Response> | null {
  if (pathname !== WARBANDS_PATH || method !== 'GET') return null;
  const name = activeWarbandScenario();
  if (name === 'unsupported') return Promise.resolve(json({ contractVersion: 1, error: 'not_found' }, 404));
  if (name === 'failing') return Promise.resolve(json({ contractVersion: 1, error: 'store_not_ready' }, 503));
  const body = warbandsBody(name, clockOverride ?? Date.now());
  return Promise.resolve(json({ ...body, items: body.items.filter((member) => !hiddenBots.has(member.bindingId)) }));
}
