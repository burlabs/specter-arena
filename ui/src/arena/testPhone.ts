import { act } from '@testing-library/react';
import { vi } from 'vitest';
import { PHONE } from './usePhone';

/** Gives jsdom a `matchMedia` whose phone query answers `phone`. The returned call turns it on or off. Undo with `vi.unstubAllGlobals()`. */
export function stubPhone(phone: boolean): (next: boolean) => void {
  let matches = phone;
  const listeners = new Set<() => void>();
  vi.stubGlobal('matchMedia', (media: string) => ({
    get matches() {
      return media === PHONE && matches;
    },
    addEventListener: (_type: string, listener: () => void) => void listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => void listeners.delete(listener),
  }));
  return (next) => {
    matches = next;
    act(() => listeners.forEach((listener) => listener()));
  };
}
