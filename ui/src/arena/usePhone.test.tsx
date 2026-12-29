import { readFileSync } from 'node:fs';
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { stubPhone } from './testPhone';
import { PHONE, usePhone } from './usePhone';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('usePhone', () => {
  it('is false in a browser without matchMedia', () => {
    expect(renderHook(() => usePhone()).result.current).toBe(false);
  });

  it('is right on the first render and follows the window', () => {
    const turn = stubPhone(true);
    const seen: boolean[] = [];
    const { result, unmount } = renderHook(() => {
      const phone = usePhone();
      seen.push(phone);
      return phone;
    });
    expect(seen[0]).toBe(true);
    turn(false);
    expect(result.current).toBe(false);
    unmount();
    turn(true);
    expect(result.current).toBe(false);
  });

  it('is the query of the one phone block in arena.css', () => {
    const css = readFileSync('ui/src/arena/arena.css', 'utf8');
    expect(css.split(`@media ${PHONE} {`)).toHaveLength(2);
  });
});
