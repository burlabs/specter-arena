import { afterEach, describe, expect, it, vi } from 'vitest';
import { sampleFrame } from '../../test-support/arena-frame.ts';
import { markersOfFrame, parseSpikeFlag, readSpikeFlag, SPIKE_FLAG_KEY } from './spikeScene.ts';

afterEach(() => {
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe('parseSpikeFlag', () => {
  it('is on only for the exact versioned value', () => {
    expect(parseSpikeFlag('{"v":1,"on":true}')).toBe(true);
    for (const raw of [null, '', 'nope', '{"v":2,"on":true}', '{"v":1,"on":"yes"}', '{"v":1}', 'null', '3']) expect(parseSpikeFlag(raw)).toBe(false);
  });
});

describe('readSpikeFlag', () => {
  it('reads the flag from localStorage', () => {
    expect(readSpikeFlag()).toBe(false);
    window.localStorage.setItem(SPIKE_FLAG_KEY, '{"v":1,"on":true}');
    expect(readSpikeFlag()).toBe(true);
  });

  it('is off when storage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    expect(readSpikeFlag()).toBe(false);
  });
});

describe('markersOfFrame', () => {
  it('turns the frame’s Bots and tasks into markers keyed by bindingId and task id', () => {
    const frame = sampleFrame();
    const markers = markersOfFrame(frame);
    expect(markers.filter((marker) => marker.kind === 'specter').map((marker) => marker.id)).toEqual(['spike-test-a', 'spike-test-b']);
    expect(markers.filter((marker) => marker.kind === 'task').map((marker) => marker.id)).toEqual(frame.tasks.map((task) => task.taskId));
  });

  it('maps map-normalised placements onto the ground plane, centred, with the map’s aspect', () => {
    const frame = sampleFrame();
    const first = frame.specters[0]!;
    const marker = markersOfFrame(frame)[0]!;
    expect(marker.x).toBeCloseTo((first.placement!.x - 0.5) * 8);
    expect(marker.z).toBeCloseTo((first.placement!.y - 0.5) * 8 * (frame.map.height / frame.map.width));
  });

  it('draws nothing for no frame, and skips an entity with no placement', () => {
    expect(markersOfFrame(null)).toEqual([]);
    const frame = sampleFrame();
    const unplaced = { ...frame, specters: frame.specters.map((specter) => ({ ...specter, placement: null })), tasks: [] };
    expect(markersOfFrame(unplaced)).toEqual([]);
  });
});
