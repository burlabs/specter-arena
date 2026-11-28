import { useEffect, useMemo, useRef, useState } from 'react';
import { EMPTY_SIGNATURE, EMPTY_SNAPSHOT, advance, initialPlanner, plannerInputOf, requestCast, signatureOf, snapshotOf, ultimateWarmList } from './exchangePlanner';
import type { ExchangeSnapshot, PlannerState } from './exchangePlanner';
import type { SceneModel } from './sceneModel';
import { useUltimateAssets, warmUltimate } from './ultimateAssets';
import type { MilestoneRise } from './useArenaScene';

/**
 * Drives the hero attacks and minion recoils of one mounted scene with a single timer that always points at the next
 * moment something changes. `enabled` is false for reduced motion, a hidden tab, the user's pause, and a paused
 * collector: the timer is cleared and the planner is forgotten, so the next start is fresh and nothing catches up.
 * `holdUntil` (shared contract SC-1) keeps a Specter from starting any exchange before its time. A Specter's Ultimate
 * sheets are requested only shortly before the planner would start that Ultimate. Nothing here reads or writes anything
 * outside the page.
 */
export function useArenaExchanges(model: SceneModel | null, enabled: boolean, rises: readonly MilestoneRise[], holdUntil?: ReadonlyMap<string, number>): ExchangeSnapshot {
  const planner = useRef<PlannerState>(initialPlanner());
  const handled = useRef<ReadonlySet<string>>(new Set());
  const signature = useRef(EMPTY_SIGNATURE);
  const [snapshot, setSnapshot] = useState<ExchangeSnapshot>(EMPTY_SNAPSHOT);
  const assets = useUltimateAssets();
  const input = useMemo(() => (model === null ? null : { ...plannerInputOf(model), holdUntil, ultimate: assets }), [model, holdUntil, assets]);

  useEffect(() => {
    if (!enabled || input === null) {
      planner.current = initialPlanner();
      handled.current = new Set();
      signature.current = EMPTY_SIGNATURE;
      setSnapshot((current) => (current === EMPTY_SNAPSHOT ? current : EMPTY_SNAPSHOT));
      return;
    }
    let timer: number | undefined;
    const tick = () => {
      const now = Date.now();
      const result = advance(planner.current, input, now);
      planner.current = result.state;
      for (const heroId of ultimateWarmList(result.state, input, now)) warmUltimate(heroId);
      const next = snapshotOf(result.state, now);
      const nextSignature = signatureOf(next);
      if (nextSignature !== signature.current) {
        signature.current = nextSignature;
        setSnapshot(next);
      }
      timer = result.nextWakeMs === null ? undefined : window.setTimeout(tick, Math.max(0, result.nextWakeMs - Date.now()));
    };
    const fresh = rises.filter((rise) => !handled.current.has(rise.id));
    if (fresh.length > 0) {
      for (const rise of fresh) planner.current = requestCast(planner.current, input, rise.workId, Date.now());
    }
    handled.current = new Set(rises.map((rise) => rise.id));
    tick();
    return () => window.clearTimeout(timer);
  }, [enabled, input, rises]);

  return snapshot;
}
