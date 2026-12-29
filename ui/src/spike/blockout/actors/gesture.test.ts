import { describe, expect, it } from 'vitest';
import { CLICK_MOVE_PX, createGesture } from './gesture.ts';

describe('createGesture', () => {
  it('is a click when the pointer stays within the threshold, and never pans', () => {
    const gesture = createGesture();
    gesture.down({ x: 10, y: 10 });
    expect(gesture.move({ x: 10 + CLICK_MOVE_PX - 1, y: 10 })).toBeNull();
    expect(gesture.up()).toBe('click');
  });

  it('is a drag once the pointer passes the threshold: it pans from the start and every move after, and the release does not select', () => {
    const gesture = createGesture(5);
    gesture.down({ x: 0, y: 0 });
    expect(gesture.move({ x: 3, y: 0 })).toBeNull();
    expect(gesture.move({ x: 8, y: 2 })).toEqual({ x: 8, y: 2 });
    expect(gesture.move({ x: 10, y: 2 })).toEqual({ x: 2, y: 0 });
    gesture.move({ x: 0, y: 0 });
    expect(gesture.up()).toBe('drag');
  });

  it('stays a drag even if the pointer returns to where it started', () => {
    const gesture = createGesture(5);
    gesture.down({ x: 0, y: 0 });
    gesture.move({ x: 20, y: 0 });
    gesture.move({ x: 0, y: 0 });
    expect(gesture.up()).toBe('drag');
  });

  it('has nothing to report without a press, after a release, or after a cancel', () => {
    const gesture = createGesture();
    expect(gesture.move({ x: 1, y: 1 })).toBeNull();
    expect(gesture.up()).toBeNull();
    gesture.down({ x: 0, y: 0 });
    gesture.up();
    expect(gesture.up()).toBeNull();
    gesture.down({ x: 0, y: 0 });
    gesture.cancel();
    expect(gesture.up()).toBeNull();
    expect(gesture.move({ x: 50, y: 0 })).toBeNull();
  });
});
