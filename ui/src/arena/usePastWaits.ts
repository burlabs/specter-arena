import { useEffect, useState } from 'react';
import type { WaitsV1 } from '../contracts/types';
import { useHostApi, waitsPath } from '../host';
import { parseWaits } from './waits';

export interface PastWaits {
  /** Waits that overlapped the period, open or ended. With `truncated` it is only the first ones, so not a total. */
  total: number;
  truncated: boolean;
  /** Chats whose wait has no recent reading, so it is not in `total`. */
  unknownCount: number;
  byBot: ReadonlyMap<string, number>;
}

export function pastWaitsOf(body: WaitsV1): PastWaits {
  const byBot = new Map<string, number>();
  for (const wait of body.items) byBot.set(wait.bindingId, (byBot.get(wait.bindingId) ?? 0) + 1);
  return { total: body.items.length, truncated: body.truncated, unknownCount: body.unknownCount, byBot };
}

/** The waits of one past period, read once. Null while it loads and when the read fails or the route is missing: the figure is then left out, never zero. */
export function usePastWaits({ fromMs, toMs }: { fromMs: number; toMs: number }): PastWaits | null {
  const api = useHostApi();
  const [past, setPast] = useState<PastWaits | null>(null);
  useEffect(() => {
    let live = true;
    setPast(null);
    api
      .getJson<unknown>(waitsPath({ fromMs, toMs }))
      .then((body) => pastWaitsOf(parseWaits(body)))
      .then(
        (next) => {
          if (live) setPast(next);
        },
        () => undefined,
      );
    return () => {
      live = false;
    };
  }, [api, fromMs, toMs]);
  return past;
}
