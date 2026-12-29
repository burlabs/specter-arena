import { useCallback } from 'react';
import { useHostApi, warbandsPath } from '../host';
import { usePolled } from '../observatory/usePolled';
import { arenaFailureOf } from './useArenaWork';
import { parseWarbands } from './warbands';
import type { WarbandsView } from './warbands';

/**
 * The helper chats of every Bot (`GET /api/warbands`), polled like the waits. A 404 means the backend has no such route,
 * and the feature is hidden (null). A failed read keeps the last answer and marks it stale.
 */
export function useWarbands(): WarbandsView | null {
  const api = useHostApi();
  const load = useCallback(async () => parseWarbands(await api.getJson<unknown>(warbandsPath())), [api]);
  const { data, error } = usePolled(load, 'arena-warbands');
  return data === null || (error !== null && arenaFailureOf(error) === 'unsupported') ? null : { ...data, stale: data.truncated || error !== null };
}
