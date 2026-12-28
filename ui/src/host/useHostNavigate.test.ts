import { fixtureNavigations } from '@kirocrew/app-sdk';
import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chatPath, useHostNavigate, type HostPath } from './useHostNavigate';

describe('chatPath (FP-65-AC08)', () => {
  it('builds /chat?sid= with the encoded key', () => {
    expect(chatPath('chat-4-1794779970')).toBe('/chat?sid=chat-4-1794779970');
    expect(chatPath('member-abc.memory-x:y')).toBe('/chat?sid=member-abc.memory-x%3Ay');
  });

  it('drops one leading dashboard: and only one', () => {
    expect(chatPath('dashboard:chat-1-2')).toBe('/chat?sid=chat-1-2');
    expect(chatPath('dashboard:dashboard:x')).toBe('/chat?sid=dashboard%3Ax');
  });

  it.each(['', 'a/b', 'a b', 'a&b=1', '../x', 'x'.repeat(257), 'dashboard:'])('falls back to /members for %j', (key) => {
    expect(chatPath(key)).toBe('/members');
  });

  it('stays inside the navigation pattern for the longest valid key', () => {
    expect(chatPath(':'.repeat(256))).toBe(`/chat?sid=${'%3A'.repeat(256)}`);
  });
});

afterEach(() => {
  vi.doUnmock('@kirocrew/app-sdk');
  vi.resetModules();
  vi.unstubAllGlobals();
});

describe('useHostNavigate', () => {
  it('hands /members to the host function', () => {
    const { result } = renderHook(() => useHostNavigate());
    result.current('/members');
    expect(fixtureNavigations).toEqual(['/members']);
  });

  it('hands /schedule to the host function (FP-67-AC13)', () => {
    const { result } = renderHook(() => useHostNavigate());
    result.current('/schedule');
    expect(fixtureNavigations).toEqual(['/schedule']);
  });

  it('hands a validated chat path to the host function (FP-65-AC08)', () => {
    const { result } = renderHook(() => useHostNavigate());
    result.current('/chat?sid=abc');
    result.current(chatPath('chat-4-1794779970'));
    expect(fixtureNavigations).toEqual(['/chat?sid=abc', '/chat?sid=chat-4-1794779970']);
  });

  it.each(['//host', '/chat?sid=a&x=1', '/chat', '/chat?sid=', '/chat?sid=a/b', '/members/x', 'https://example.com/members', `/chat?sid=${'a'.repeat(769)}`])(
    'refuses %s even if the type is bypassed',
    (path) => {
      const { result } = renderHook(() => useHostNavigate());
      result.current(path as HostPath);
      expect(fixtureNavigations).toEqual([]);
    },
  );

  it('falls back to a page load when the host module has no useNavigate', async () => {
    vi.resetModules();
    vi.doMock('@kirocrew/app-sdk', () => ({ useAppApi: () => ({}) }));
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, assign });
    const fresh = await import('./useHostNavigate');
    const { result } = renderHook(() => fresh.useHostNavigate());
    result.current('/members');
    expect(assign).toHaveBeenCalledExactlyOnceWith('/members');
  });
});
