import { describe, expect, it } from 'vitest';
import { liveClock, practiceClock, recapClock } from './animationClock';

describe('liveClock', () => {
  it('counts monotonic elapsed time from its anchor and ignores wall-clock jumps', () => {
    let mono = 5_000;
    const clock = liveClock(1_700_000_000_000, () => mono);
    expect(clock.nowMs()).toBe(0);
    mono = 5_750;
    expect(clock.nowMs()).toBe(750);
    expect(clock.mode).toBe('live');
  });

  it('never moves backwards', () => {
    let mono = 100;
    const clock = liveClock(0, () => mono);
    mono = 400;
    expect(clock.nowMs()).toBe(300);
    mono = 250;
    expect(clock.nowMs()).toBe(300);
  });

  it('maps an event start from the wall clock onto the elapsed scale', () => {
    const clock = liveClock(1_700_000_000_000, () => 0);
    expect(clock.atEvent(1_700_000_002_500)).toBe(2_500);
    expect(clock.atEvent(1_699_999_999_000)).toBe(-1_000);
  });
});

describe('recapClock', () => {
  it('reads the playback cursor and the timeline mapping, not any timer', () => {
    let cursor = 0;
    const clock = recapClock(() => cursor, (sourceMs) => (sourceMs - 1_000) / 10);
    cursor = 4_200;
    expect(clock.nowMs()).toBe(4_200);
    cursor = 100;
    expect(clock.nowMs()).toBe(100);
    expect(clock.atEvent(3_000)).toBe(200);
    expect(clock.mode).toBe('recap');
  });
});

describe('practiceClock', () => {
  it('starts at zero, shares nothing with source time and keeps event offsets as they are', () => {
    let mono = 9_000;
    const clock = practiceClock(() => mono);
    expect(clock.nowMs()).toBe(0);
    mono = 9_400;
    expect(clock.nowMs()).toBe(400);
    expect(clock.atEvent(250)).toBe(250);
    expect(clock.mode).toBe('practice');
  });

  it('is independent of a live clock over the same monotonic source', () => {
    let mono = 1_000;
    const live = liveClock(0, () => mono);
    mono = 2_000;
    const practice = practiceClock(() => mono);
    mono = 2_500;
    expect([live.nowMs(), practice.nowMs()]).toEqual([1_500, 500]);
  });

  it('never moves backwards', () => {
    let mono = 10;
    const clock = practiceClock(() => mono);
    mono = 50;
    expect(clock.nowMs()).toBe(40);
    mono = 20;
    expect(clock.nowMs()).toBe(40);
  });
});
