import { describe, expect, it } from 'vitest';
import type { WarbandMemberV1, WarbandStateV1 } from '../contracts/types';
import { WARBAND } from './copy';
import { helpersOf, parseWarbands, totalsOf } from './warbands';

const NOW = 1_800_000_000_000;
const member = (n: number, state: WarbandStateV1 = 'working', sinceMs: number | null = null, bindingId = 'bnd_1'): WarbandMemberV1 => ({
  contractVersion: 1,
  memberId: `att_${n.toString(16).padStart(24, '0')}`,
  bindingId,
  state,
  sinceMs,
});
const body = (items: unknown[], extra: object = {}) => ({ contractVersion: 1, asOfMs: NOW, items, truncated: false, ...extra });

describe('parseWarbands fails closed', () => {
  it('reads a valid body, an empty one and one at the cap', () => {
    expect(parseWarbands(body([member(1), member(2, 'resting', NOW)])).items).toHaveLength(2);
    expect(parseWarbands(body([])).items).toEqual([]);
    expect(parseWarbands(body(Array.from({ length: 200 }, (_, i) => member(i)))).items).toHaveLength(200);
  });

  it.each([
    ['not an object', null],
    ['another version', body([], { contractVersion: 2 })],
    ['an extra key', body([], { unknownCount: 0 })],
    ['a bad clock', body([], { asOfMs: -1 })],
    ['a bad truncated flag', body([], { truncated: 'no' })],
    ['201 members', body(Array.from({ length: 201 }, (_, i) => member(i)))],
    ['a member with a chat key', body([{ ...member(1), chatKey: 'chat-4-1' }])],
    ['a state outside the contract', body([{ ...member(1), state: 'done' }])],
    ['a bad since', body([{ ...member(1), sinceMs: 1.5 }])],
    ['a waiting helper with no since', body([member(1, 'waiting')])],
    ['a resting helper with no since', body([member(1, 'resting')])],
    ['a working helper with a since', body([member(1, 'working', NOW)])],
    ['an unknown helper with a since', body([member(1, 'unknown', NOW)])],
  ])('refuses %s', (_name, value) => {
    expect(() => parseWarbands(value)).toThrow('unexpected list body');
  });
});

describe('a warband', () => {
  it('holds the helpers of one Bot in the order they came', () => {
    const all = body([member(1), member(2, 'resting', NOW, 'bnd_2'), member(3)]) as Parameters<typeof helpersOf>[0];
    expect(helpersOf(all, 'bnd_1')).toEqual([member(1), member(3)]);
    expect(helpersOf(all, 'bnd_3')).toEqual([]);
    expect(helpersOf(null, 'bnd_1')).toEqual([]);
  });

  it('gives the totals, one helper in the singular, and nothing for no helper (FP-69-AC11)', () => {
    expect(totalsOf([])).toBeNull();
    expect(totalsOf([member(1)])).toBe('1 helper: 1 working');
    expect(totalsOf([member(1), member(2, 'resting', NOW), member(3)])).toBe('3 helpers: 2 working, 1 resting');
    expect(totalsOf([member(1, 'resting', NOW), member(2, 'unknown'), member(3, 'waiting', NOW), member(4)])).toBe('4 helpers: 1 working, 1 waiting, 1 unknown, 1 resting');
    expect(totalsOf(Array.from({ length: 10 }, (_, i) => member(i)))).toBe('10 helpers: 10 working');
  });
});

describe('FP-69-AC12: the Warband words', () => {
  it('never claim a result or a run length', () => {
    const all = [WARBAND.totals(3, ['x']), WARBAND.totals(1, ['x']), WARBAND.stale, WARBAND.guide];
    expect(all).toHaveLength(Object.keys(WARBAND).length + 1);
    for (const text of all) expect(text).not.toMatch(/\b(done|finish\w*|completed?|succe\w*|fail\w*|ran for|running for|working for)\b/i);
  });
});
