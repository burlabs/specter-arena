import { WARBANDS_KEYS, WARBAND_MEMBER_KEYS } from '../contracts/types';
import type { WarbandMemberV1, WarbandStateV1, WarbandsV1 } from '../contracts/types';
import { WARBAND } from './copy';
import { isMs } from '../tasks/model';
import { isShape, parseList } from './waits';

/**
 * The eyes of a spirit in each state: open, none or closed. The keys are the states, in the order of the totals and of the
 * drawing. A waiting helper has no spirit: its FP-65 wisp already draws it.
 */
export const EYES: Record<WarbandStateV1, string | null> = { working: 'M-7 0v5M7 0v5', waiting: null, unknown: '', resting: 'M-12 4h9M3 4h9' };
export const STATES = Object.keys(EYES) as WarbandStateV1[];

/** `warbands.v1`. Fails closed on anything the contract does not allow. The two ids are only compared, never shown. */
export const parseWarbands = (body: unknown): WarbandsV1 =>
  parseList(body, WARBANDS_KEYS, (item) => isShape(item, WARBAND_MEMBER_KEYS) && STATES.includes(item.state as WarbandStateV1) && (item.state === 'waiting' || item.state === 'resting' ? isMs(item.sinceMs) : item.sinceMs === null)) as WarbandsV1;

/** The last good answer, and whether it is cut or a newer read failed. */
export type WarbandsView = WarbandsV1 & { stale: boolean };

/** One Bot's helpers, earliest start first. */
export const helpersOf = (warbands: WarbandsV1 | null | undefined, bindingId: string): WarbandMemberV1[] => warbands?.items.filter((member) => member.bindingId === bindingId) ?? [];

/** "3 helpers: 2 working, 1 resting", or null without a helper. */
export const totalsOf = (members: readonly WarbandMemberV1[]): string | null =>
  members.length === 0 ? null : WARBAND.totals(members.length, STATES.map((state) => `${members.filter((member) => member.state === state).length} ${state}`).filter((part) => !part.startsWith('0')));
