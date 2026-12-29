import { WAITS_KEYS, WAIT_ITEM_KEYS } from '../contracts/types';
import type { WaitItemV1, WaitReasonV1, WaitsV1 } from '../contracts/types';
import { ShapeError } from '../work/model';

export const MAX_WAITS = 200;
/** From this long the chains burn brighter, the first row is filled and the minimap rings the Specter. */
export const HOT_MS = 5 * 60_000;
/** How long a freed row says "No longer waiting". */
export const FREED_MS = 8_000;

const WAIT_ID = /^wai_[0-9a-f]{24}$/;
const CHAT_KEY = /^[A-Za-z0-9_.:-]{1,256}$/;
const REASONS: readonly string[] = ['approval-pending', 'question-pending'];

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isMs = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const hasExactKeys = (value: Record<string, unknown>, keys: Record<string, true>): boolean => {
  const names = Object.keys(keys);
  return Object.keys(value).length === names.length && names.every((name) => name in value);
};
const bad = (what: string): never => {
  throw new ShapeError(`unexpected waits body: ${what}`);
};

function isWaitItem(value: unknown): value is WaitItemV1 {
  return (
    isObject(value) &&
    hasExactKeys(value, WAIT_ITEM_KEYS) &&
    value.contractVersion === 1 &&
    typeof value.waitId === 'string' &&
    WAIT_ID.test(value.waitId) &&
    typeof value.bindingId === 'string' &&
    value.bindingId !== '' &&
    (value.source === 'bot' || value.source === 'helper') &&
    typeof value.reasonCode === 'string' &&
    REASONS.includes(value.reasonCode) &&
    isMs(value.startedMs) &&
    (value.endedMs === null || isMs(value.endedMs)) &&
    typeof value.gapOverlap === 'boolean' &&
    typeof value.chatKey === 'string' &&
    CHAT_KEY.test(value.chatKey)
  );
}

/** `waits.v1`. Fails closed on anything the contract does not allow. */
export function parseWaits(body: unknown): WaitsV1 {
  if (!isObject(body) || !hasExactKeys(body, WAITS_KEYS) || body.contractVersion !== 1) return bad('shape');
  const { asOfMs, items, truncated, unknownCount } = body;
  if (!isMs(asOfMs) || typeof truncated !== 'boolean' || !isMs(unknownCount)) return bad('fields');
  if (!Array.isArray(items) || items.length > MAX_WAITS || !items.every(isWaitItem)) return bad('items');
  return body as unknown as WaitsV1;
}

/** Longest wait first: earliest start, then the id, so the order never flickers. */
export const longestFirst = (items: readonly WaitItemV1[]): WaitItemV1[] =>
  [...items].sort((a, b) => a.startedMs - b.startedMs || (a.waitId < b.waitId ? -1 : a.waitId > b.waitId ? 1 : 0));

/** Elapsed time by the store clock: `asOfMs - startedMs`, plus the time since that answer arrived. Never a countdown. */
export const elapsedMs = (wait: Pick<WaitItemV1, 'startedMs'>, asOfMs: number, sinceAnswerMs: number): number => Math.max(0, asOfMs - wait.startedMs + Math.max(0, sinceAnswerMs));

export function elapsedWords(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return 'under 1 min';
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

export type WaitEmblem = 'approval' | 'question';
export const emblemOf = (reason: WaitReasonV1): WaitEmblem => (reason === 'approval-pending' ? 'approval' : 'question');

/** What the map draws for one wait: the reason, whether it is past five minutes, and its elapsed words. */
export interface BoundMark {
  waitId: string;
  reason: WaitReasonV1;
  hot: boolean;
  elapsed: string;
}

export interface SceneWaits {
  /** A Bot's own chat waits: its Specter is bound. */
  own: ReadonlyMap<string, BoundMark>;
  /** Helper chats a Bot started that wait: bound wisps beside its Specter, which keeps its own state. */
  wisps: ReadonlyMap<string, readonly BoundMark[]>;
  /** Bots with a wait that just ended: the chains break once. */
  freed: ReadonlySet<string>;
  /** Bots with any wait past five minutes: the minimap rings them. */
  hot: ReadonlySet<string>;
}

export const NO_SCENE_WAITS: SceneWaits = { own: new Map(), wisps: new Map(), freed: new Set(), hot: new Set() };

/** Pure: the map's view of the open waits at one moment. */
export function sceneWaitsOf(view: { items: readonly WaitItemV1[]; freed: readonly WaitItemV1[]; asOfMs: number; receivedAtMs: number } | null, nowMs: number): SceneWaits {
  if (view === null) return NO_SCENE_WAITS;
  const own = new Map<string, BoundMark>();
  const wisps = new Map<string, BoundMark[]>();
  const hot = new Set<string>();
  for (const wait of view.items) {
    const ms = elapsedMs(wait, view.asOfMs, nowMs - view.receivedAtMs);
    const mark: BoundMark = { waitId: wait.waitId, reason: wait.reasonCode, hot: ms >= HOT_MS, elapsed: elapsedWords(ms) };
    if (mark.hot) hot.add(wait.bindingId);
    if (wait.source === 'bot') {
      if (!own.has(wait.bindingId)) own.set(wait.bindingId, mark);
    } else wisps.set(wait.bindingId, [...(wisps.get(wait.bindingId) ?? []), mark]);
  }
  return { own, wisps, freed: new Set(view.freed.map((wait) => wait.bindingId)), hot };
}
