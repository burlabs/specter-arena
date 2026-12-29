import { describe, expect, it, vi } from 'vitest';
import { createGenerationGate, generationKeyOf } from './presentationGeneration';
import { guardCallbacks } from './rendererContract';

describe('generation gate', () => {
  it('starts at zero and advances by one', () => {
    const gate = createGenerationGate();
    expect(gate.current()).toBe(0);
    expect(gate.advance()).toBe(1);
    expect(gate.current()).toBe(1);
  });

  it('moves only when the mode or target key changes', () => {
    const gate = createGenerationGate();
    expect(gate.track(generationKeyOf('live', 'arena'))).toBe(0);
    expect(gate.track(generationKeyOf('live', 'arena'))).toBe(0);
    expect(gate.track(generationKeyOf('recap', 'week'))).toBe(1);
    expect(gate.track(generationKeyOf('recap', 'day'))).toBe(2);
    expect(gate.track(generationKeyOf('recap', 'day'))).toBe(2);
    expect(gate.track(generationKeyOf('live', 'arena'))).toBe(3);
  });

  it('drops a callback made under an older generation and passes its arguments while current', () => {
    const gate = createGenerationGate();
    const seen = vi.fn();
    const guarded = gate.guard(seen);
    guarded('first');
    gate.advance();
    guarded('stale');
    expect(seen.mock.calls).toEqual([['first']]);
    gate.guard(seen)('fresh');
    expect(seen).toHaveBeenLastCalledWith('fresh');
  });

  it('guards a given generation, so a late callback from before a change is dropped', () => {
    const gate = createGenerationGate();
    const seen = vi.fn();
    const old = gate.guard(seen, 0);
    gate.track('live:arena');
    gate.track('recap:week');
    old('late');
    expect(seen).not.toHaveBeenCalled();
  });
});

describe('guardCallbacks', () => {
  it('drops stale selection and lifecycle reports and lets current ones through', () => {
    const gate = createGenerationGate();
    const callbacks = { onSelect: vi.fn(), onLifecycle: vi.fn() };
    const guarded = guardCallbacks(callbacks, gate);
    guarded.onSelect('bnd_1');
    guarded.onLifecycle('ready');
    gate.advance();
    guarded.onSelect('bnd_2');
    guarded.onLifecycle('lost');
    expect(callbacks.onSelect.mock.calls).toEqual([['bnd_1']]);
    expect(callbacks.onLifecycle.mock.calls).toEqual([['ready']]);
    const next = guardCallbacks(callbacks, gate);
    next.onSelect(null);
    expect(callbacks.onSelect).toHaveBeenLastCalledWith(null);
  });
});
