import { useState } from 'react';
import { TRACKING_ITEM_KEYS, TRACKING_KEYS } from '../contracts/types';
import type { TrackingItemV1, TrackingV1 } from '../contracts/types';
import { HostApiError, TRACKING_PATH, trackingChangePath, useHostApi } from '../host';
import { usePolled } from '../observatory/usePolled';
import { hasExactKeys, isMs, isObject } from '../tasks/model';
import { ShapeError } from '../work/model';

const BINDING_ID = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_ITEMS = 500;

/** Fails closed on a body that is not `tracking.v1`: exact keys, at most 500 items, and a tracked bot is always gone. */
export function parseTracking(body: unknown): TrackingV1 {
  const isItem = (item: unknown) =>
    isObject(item) &&
    hasExactKeys(item, TRACKING_ITEM_KEYS) &&
    typeof item.bindingId === 'string' &&
    BINDING_ID.test(item.bindingId) &&
    typeof item.tracked === 'boolean' &&
    typeof item.goneFromCrew === 'boolean' &&
    (!item.tracked || item.goneFromCrew) &&
    isMs(item.sinceMs) &&
    (item.displayName === null || typeof item.displayName === 'string');
  if (isObject(body) && hasExactKeys(body, TRACKING_KEYS) && body.contractVersion === 1 && isMs(body.asOfMs) && typeof body.truncated === 'boolean' && Array.isArray(body.items) && body.items.length <= MAX_ITEMS && body.items.every(isItem)) return body as unknown as TrackingV1;
  throw new ShapeError('tracking');
}

export interface Tracking {
  /** The untracked bots and the bots gone from Crew. Null until read: no bot may be taken for gone for good before that. Undefined when this backend has no tracking routes. */
  items: readonly TrackingItemV1[] | null | undefined;
  /** True when more bots are untracked or gone than the list holds. */
  truncated: boolean;
  failed: boolean;
  change: (bindingId: string, tracked: boolean) => void;
}

/** `GET /api/tracking`, polled, and the two changes. Repeating a change is harmless: the backend ignores the second. */
export function useTracking(onChanged: (bindingId: string, tracked: boolean) => void): Tracking {
  const api = useHostApi();
  const { data, error } = usePolled(() => api.getJson<unknown>(TRACKING_PATH).then(parseTracking), 'tracking');
  const [posted, setPosted] = useState<TrackingV1 | null>(null);
  const [failed, setFailed] = useState(false);
  // The newest answer by the store clock, so a poll that left before a change never undoes it on screen.
  const newest = posted !== null && posted.asOfMs >= (data?.asOfMs ?? 0) ? posted : data;
  return {
    items: newest?.items ?? (error instanceof HostApiError && error.status === 404 ? undefined : null),
    truncated: newest?.truncated ?? false,
    failed,
    change: (bindingId, tracked) =>
      void api
        .postJson<unknown>(trackingChangePath(bindingId, tracked), {})
        .then((body) => {
          setPosted(parseTracking(body));
          setFailed(false);
          onChanged(bindingId, tracked);
        })
        .catch(() => setFailed(true)),
  };
}
