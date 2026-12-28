// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { WaitItemV1 } from '../contracts/types';
import { ShapeError } from '../work/model';
import { HOT_MS, MAX_WAITS, NO_SCENE_WAITS, elapsedMs, elapsedWords, emblemOf, longestFirst, parseWaits, sceneWaitsOf } from './waits';

const MIN = 60_000;
const item = (n: number, over: Partial<WaitItemV1> = {}): WaitItemV1 => ({
  contractVersion: 1,
  waitId: `wai_${n.toString(16).padStart(24, '0')}`,
  bindingId: `bnd_${'a'.repeat(23)}${n}`,
  source: 'helper',
  reasonCode: 'approval-pending',
  startedMs: 1_000_000 - n * MIN,
  endedMs: null,
  gapOverlap: false,
  chatKey: `chat-${n}-1794779970`,
  ...over,
});
const body = (items: unknown[], over: Record<string, unknown> = {}) => ({ contractVersion: 1, asOfMs: 1_000_000, items, truncated: false, unknownCount: 0, ...over });

describe('parseWaits', () => {
  it('accepts a waits.v1 body', () => {
    expect(parseWaits(body([item(1), item(2, { source: 'bot', reasonCode: 'question-pending', endedMs: 999_999 })])).items).toHaveLength(2);
    expect(parseWaits(body([])).items).toEqual([]);
  });

  it.each([
    ['not an object', null],
    ['an extra key', { ...body([]), chatKeys: [] }],
    ['version 2', body([], { contractVersion: 2 })],
    ['a negative unknown count', body([], { unknownCount: -1 })],
    ['a string clock', body([], { asOfMs: '1' })],
    ['truncated not boolean', body([], { truncated: 1 })],
    ['items not a list', body([], { items: {} })],
    ['too many items', body(Array.from({ length: MAX_WAITS + 1 }, (_, n) => item(n)))],
    ['an item with text', body([{ ...item(1), title: 'Secret plan' }])],
    ['a bad chat key', body([item(1, { chatKey: 'a/b' })])],
    ['a bad wait id', body([item(1, { waitId: 'wai_x' })])],
    ['an unknown reason', body([item(1, { reasonCode: 'expired' as WaitItemV1['reasonCode'] })])],
    ['an unknown source', body([item(1, { source: 'cron' as WaitItemV1['source'] })])],
    ['an empty binding', body([item(1, { bindingId: '' })])],
    ['a string end', body([item(1, { endedMs: '2' as unknown as number })])],
    ['gap overlap not boolean', body([item(1, { gapOverlap: 0 as unknown as boolean })])],
  ])('refuses %s', (_, value) => {
    expect(() => parseWaits(value)).toThrow(ShapeError);
  });
});

describe('order and elapsed time (FP-65-AC09)', () => {
  it('puts the longest wait first, ties by id', () => {
    const a = item(1, { startedMs: 5 });
    const b = item(2, { startedMs: 1 });
    const c = item(3, { startedMs: 5 });
    expect(longestFirst([a, c, b]).map((w) => w.waitId)).toEqual([b.waitId, a.waitId, c.waitId]);
    expect(longestFirst([c, a]).map((w) => w.waitId)).toEqual([a.waitId, c.waitId]);
  });

  it('counts by the store clock plus the time since the answer, never below zero', () => {
    expect(elapsedMs({ startedMs: 1000 }, 61_000, 0)).toBe(60_000);
    expect(elapsedMs({ startedMs: 1000 }, 61_000, 30_000)).toBe(90_000);
    expect(elapsedMs({ startedMs: 1000 }, 61_000, -5_000)).toBe(60_000);
    expect(elapsedMs({ startedMs: 9000 }, 1000, 0)).toBe(0);
  });

  it('words minutes and hours, never a countdown', () => {
    expect(elapsedWords(30_000)).toBe('under 1 min');
    expect(elapsedWords(7 * MIN + 59_000)).toBe('7 min');
    expect(elapsedWords(60 * MIN)).toBe('1 h');
    expect(elapsedWords(75 * MIN)).toBe('1 h 15 min');
  });

  it('maps each reason to its emblem', () => {
    expect(emblemOf('approval-pending')).toBe('approval');
    expect(emblemOf('question-pending')).toBe('question');
  });
});

describe('sceneWaitsOf (FP-65-AC10)', () => {
  it('binds the Specter for an own-chat wait and adds a wisp for each helper wait, ringing those past five minutes', () => {
    const own = item(1, { source: 'bot', bindingId: 'bnd_one', startedMs: 1_000_000 - HOT_MS });
    const ownAgain = item(9, { source: 'bot', bindingId: 'bnd_one', startedMs: 999_000 });
    const helperA = item(2, { bindingId: 'bnd_two', startedMs: 999_000, reasonCode: 'question-pending' });
    const helperB = item(3, { bindingId: 'bnd_two', startedMs: 998_000 });
    const freed = item(4, { bindingId: 'bnd_three' });
    const waits = sceneWaitsOf({ items: [own, ownAgain, helperA, helperB], freed: [freed], asOfMs: 1_000_000, receivedAtMs: 50 }, 50);
    expect(waits.own.get('bnd_one')).toEqual({ waitId: own.waitId, reason: 'approval-pending', hot: true, elapsed: '5 min' });
    expect(waits.own.has('bnd_two')).toBe(false);
    expect(waits.wisps.get('bnd_two')?.map((w) => w.reason)).toEqual(['question-pending', 'approval-pending']);
    expect([...waits.hot]).toEqual(['bnd_one']);
    expect([...waits.freed]).toEqual(['bnd_three']);
  });

  it('is empty without a reading', () => {
    expect(sceneWaitsOf(null, 0)).toBe(NO_SCENE_WAITS);
  });
});
