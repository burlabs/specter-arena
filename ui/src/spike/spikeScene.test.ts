import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseSpikeFlag, readSpikeFlag, SPIKE_ENTITIES, SPIKE_FLAG_KEY } from './spikeScene.ts';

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

describe('test entities', () => {
  it('are two fixed fake bindings with binding-id shaped keys', () => {
    expect(SPIKE_ENTITIES.map((entity) => entity.bindingId)).toEqual(['spike-test-a', 'spike-test-b']);
  });
});
