import * as sdk from '@kirocrew/app-sdk';
import { useCallback } from 'react';

/**
 * Routes recorded in docs/compatibility/handoff-routes.json: the Bots page, the Schedule page (FP-67), and one chat by its validated key
 * (`open-bot-chat`, FP-65). Nothing else may be navigated to.
 */
export type HostPath = '/members' | '/schedule' | `/chat?sid=${string}`;

const ALLOWED_PATHS: readonly string[] = ['/members', '/schedule'];
/** The only chat path accepted: an encoded key of the characters `chatPath` lets through, nothing after it. */
const CHAT_PATH = /^\/chat\?sid=[A-Za-z0-9_.%-]{1,768}$/;
/** A Crew chat key, as `_SLOT_KEY` in backend/specter_arena/store/validate.py and `wait-item.v1` `chatKey`. */
const CHAT_KEY = /^[A-Za-z0-9_.:-]{1,256}$/;

function allowed(path: string): boolean {
  return ALLOWED_PATHS.includes(path) || CHAT_PATH.test(path);
}

/**
 * The Crew link of one chat, built as Crew builds it (`automations_inventory.py:538`, read in 0.17.0.6): one leading
 * `dashboard:` is dropped, then `/chat?sid=` and the encoded key. A key that fails the pattern opens the Bots page.
 */
export function chatPath(chatKey: string): HostPath {
  const key = chatKey.startsWith('dashboard:') ? chatKey.slice('dashboard:'.length) : chatKey;
  if (!CHAT_KEY.test(key)) return '/members';
  return `/chat?sid=${encodeURIComponent(key)}`;
}

// Read once at load. A named import of a missing export fails the whole app at load on the host, and
// `useNavigate` is verified on 0.12.2 only, so the namespace import is the safe way to look for it.
const useSdkNavigate: (() => (path: string) => void) | null = 'useNavigate' in sdk && typeof sdk.useNavigate === 'function' ? sdk.useNavigate : null;
const useNoNavigate = (): ((path: string) => void) | null => null;

/** The only navigation seam into the Crew dashboard: the host router when present, a page load otherwise. */
export function useHostNavigate(): (path: HostPath) => void {
  const navigate = (useSdkNavigate ?? useNoNavigate)();
  return useCallback(
    (path: HostPath) => {
      if (!allowed(path)) return;
      if (navigate !== null) navigate(path);
      else window.location.assign(path);
    },
    [navigate],
  );
}
