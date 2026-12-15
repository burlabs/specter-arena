import { describe, expect, it } from 'vitest';
import { levelSnapshotsOf, nextLevelUps } from './levelUps';
import type { LevelSnapshot } from './levelUps';
import type { SceneModel, XpReading } from './sceneModel';

const POLL = 15_000;
const seen = { visibleSincePrev: true, gapMs: POLL, pollMs: POLL };
const at = (level: number, reading: XpReading = 'ready'): ReadonlyMap<string, LevelSnapshot> => new Map([['bot_a', { level, reading }]]);

describe('nextLevelUps', () => {
  it('shows nothing on the first load', () => {
    expect(nextLevelUps(null, at(5), seen)).toEqual([]);
  });

  it.each([
    ['ready to ready, higher', at(4), at(5), ['bot_a']],
    ['ready to ready, jumping several levels', at(4), at(7), ['bot_a']],
    ['ready to ready, same', at(4), at(4), []],
    ['loading to ready', at(1, 'loading'), at(5), []],
    ['failed to ready', at(1, 'failed'), at(5), []],
    ['ready to loading', at(4), at(1, 'loading'), []],
    ['ready to failed', at(4), at(1, 'failed'), []],
    ['level goes down', at(5), at(4), []],
    ['a non-integer level', at(4), at(4.5), []],
    ['a bot that was not there before', new Map(), at(5), []],
  ])('%s', (_name, prev, next, expected) => {
    expect(nextLevelUps(prev, next, seen)).toEqual(expected);
  });

  it('shows nothing after the tab was hidden', () => {
    expect(nextLevelUps(at(4), at(5), { ...seen, visibleSincePrev: false })).toEqual([]);
  });

  it('shows nothing after a gap of more than two poll intervals, and allows exactly two', () => {
    expect(nextLevelUps(at(4), at(5), { ...seen, gapMs: 2 * POLL + 1 })).toEqual([]);
    expect(nextLevelUps(at(4), at(5), { ...seen, gapMs: 2 * POLL })).toEqual(['bot_a']);
  });

  it('returns each leveling bot once, in id order, and does not mutate frozen inputs', () => {
    const prev = Object.freeze(new Map([['bot_b', { level: 1, reading: 'ready' as const }], ['bot_a', { level: 2, reading: 'ready' as const }]]));
    const next = Object.freeze(new Map([['bot_b', { level: 2, reading: 'ready' as const }], ['bot_a', { level: 3, reading: 'ready' as const }]]));
    expect(nextLevelUps(prev, next, seen)).toEqual(['bot_a', 'bot_b']);
    expect(prev.get('bot_a')).toEqual({ level: 2, reading: 'ready' });
  });
});

describe('levelSnapshotsOf', () => {
  it('reads each Specter level with its reading, including placeholders', () => {
    const scene = { specters: [{ bindingId: 'bot_a', level: 1, xpReading: 'loading' }, { bindingId: 'bot_b', level: 4, xpReading: 'ready' }] } as unknown as SceneModel;
    expect([...levelSnapshotsOf(scene)]).toEqual([
      ['bot_a', { level: 1, reading: 'loading' }],
      ['bot_b', { level: 4, reading: 'ready' }],
    ]);
  });
});
