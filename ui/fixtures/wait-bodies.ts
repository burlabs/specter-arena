// SPECTER-FIXTURE-ONLY: the FIXTURE `GET /api/waits` (FP-65) for the preview harness and unit tests; never imported by ui/src.
import type { WaitItemV1, WaitsV1 } from '../src/contracts/types.ts';
import { appApiPath } from '../src/host/paths.ts';
import { hiddenBots } from './monitoring-bodies.ts';

const WAITS_PATH = appApiPath('/waits');
const MIN = 60_000;

/** `past` has no open wait and three that ended, which only a read with a period lists. `none` answers no waits (the default, so every existing Arena test sees an empty, valid body). */
export const WAIT_SCENARIO_NAMES = ['none', 'own', 'helper', 'twelve', 'past', 'unsupported', 'failing'] as const;
export type WaitScenarioName = (typeof WAIT_SCENARIO_NAMES)[number];

let override: WaitScenarioName | null = null;
let clockOverride: number | null = null;

/** Unit-test seam: the scenario, and optionally the store clock the body reports. Null clears both. */
export function setWaitScenario(name: WaitScenarioName | null, asOfMs: number | null = null): void {
  override = name;
  clockOverride = asOfMs;
}

const isWaitScenario = (value: string | null): value is WaitScenarioName => WAIT_SCENARIO_NAMES.some((name) => name === value);

/** The test override, else `?waits=` on the page URL, else `none`. */
export function activeWaitScenario(): WaitScenarioName {
  if (override !== null) return override;
  const requested = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('waits');
  return isWaitScenario(requested) ? requested : 'none';
}

const hex = (n: number, width: number): string => n.toString(16).padStart(width, '0');
/** The same ids the roster fixture gives its bots: 1 Atlas, 2 Brindle, and so on. */
const bindingIdOf = (n: number): string => `bnd_${'a'.repeat(20)}${hex(n, 4)}`;

export function waitOf(n: number, bot: number, source: WaitItemV1['source'], reasonCode: WaitItemV1['reasonCode'], startedMs: number): WaitItemV1 {
  return {
    contractVersion: 1,
    waitId: `wai_${'c'.repeat(20)}${hex(n, 4)}`,
    bindingId: bindingIdOf(bot),
    source,
    reasonCode,
    startedMs,
    endedMs: null,
    gapOverlap: false,
    chatKey: source === 'helper' ? `chat-${n}-1794779970` : `member-bot${bot}-0123456789ab.memory-bot${bot}`,
  };
}

export function waitsBody(name: WaitScenarioName, asOfMs: number): WaitsV1 {
  const items: WaitItemV1[] =
    name === 'own'
      ? [waitOf(1, 1, 'bot', 'approval-pending', asOfMs - 7 * MIN)]
      : name === 'helper'
        ? [waitOf(2, 2, 'helper', 'question-pending', asOfMs - 2 * MIN)]
        : name === 'twelve'
          ? Array.from({ length: 12 }, (_, i) => waitOf(i + 1, (i % 5) + 1, i % 2 === 0 ? 'helper' : 'bot', i % 3 === 0 ? 'question-pending' : 'approval-pending', asOfMs - (i + 1) * MIN))
          : [];
  return { contractVersion: 1, asOfMs, items, truncated: false, unknownCount: 0 };
}

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** Three waits of the first two bots that ended inside the period. */
const pastWaits = (toMs: number): WaitItemV1[] => [1, 1, 2].map((bot, i) => ({ ...waitOf(i + 40, bot, 'bot', 'approval-pending', toMs - (20 - i) * MIN), endedMs: toMs - (15 - i) * MIN }));

/** Null for any path that is not the waits route. */
export function waitResponse(pathname: string, method: 'GET' | 'POST', search = ''): Promise<Response> | null {
  if (pathname !== WAITS_PATH || method !== 'GET') return null;
  const name = activeWaitScenario();
  if (name === 'unsupported') return Promise.resolve(json({ contractVersion: 1, error: 'not_found' }, 404));
  if (name === 'failing') return Promise.resolve(json({ contractVersion: 1, error: 'store_not_ready' }, 503));
  const body = waitsBody(name, clockOverride ?? Date.now());
  const toMs = new URLSearchParams(search).get('toMs');
  const items = name === 'past' && toMs !== null ? pastWaits(Number(toMs)) : body.items;
  return Promise.resolve(json({ ...body, items: items.filter((wait) => !hiddenBots.has(wait.bindingId)) }));
}
