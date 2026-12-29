import type { RecapV1 } from '../contracts/types';

export const BUSIEST_MAX = 3;

export interface BusyBot {
  bindingId: string;
  /** The Bot's name, which is also the tie-break. */
  botName: string;
  ended: number;
  cleanly: number;
  otherwise: number;
}

export interface AwayCounts {
  fromMs: number;
  toMs: number;
  ended: number;
  cleanly: number;
  otherwise: number;
  stillGoing: number;
  notCollectedMs: number;
  /** The recap holds only the first tasks of the period, so no total above is a total. */
  truncated: boolean;
  /** At most three Bots on the roster, most runs ended first, ties by name. */
  busiest: BusyBot[];
}

/**
 * The card's numbers from one `recap.v1`, with the answer's own `fromMs` and `toMs` (the backend may clamp `toMs`). A run
 * counts when it ended after `fromMs` and no later than `toMs`. A Bot that is not in `names` counts in the totals and is
 * not listed. Pure: no clock.
 */
export function awayCountsOf(recap: RecapV1, names: ReadonlyMap<string, string>): AwayCounts {
  const byBot = new Map<string, BusyBot>();
  let ended = 0;
  let cleanly = 0;
  let stillGoing = 0;
  for (const task of recap.tasks) {
    if (task.endedAtMs === null) {
      stillGoing += 1;
      continue;
    }
    if (task.endedAtMs <= recap.fromMs || task.endedAtMs > recap.toMs) continue;
    const clean = task.closeReason === 'clean-end';
    ended += 1;
    if (clean) cleanly += 1;
    const botName = names.get(task.bindingId);
    if (botName === undefined) continue;
    const row = byBot.get(task.bindingId) ?? { bindingId: task.bindingId, botName, ended: 0, cleanly: 0, otherwise: 0 };
    row.ended += 1;
    if (clean) row.cleanly += 1;
    else row.otherwise += 1;
    byBot.set(task.bindingId, row);
  }
  const notCollectedMs = recap.coverage.spans.filter((span) => span.state === 'not-collected').reduce((sum, span) => sum + (span.toMs - span.fromMs), 0);
  const busiest = [...byBot.values()].sort((a, b) => b.ended - a.ended || a.botName.localeCompare(b.botName) || (a.bindingId < b.bindingId ? -1 : 1)).slice(0, BUSIEST_MAX);
  return { fromMs: recap.fromMs, toMs: recap.toMs, ended, cleanly, otherwise: ended - cleanly, stillGoing, notCollectedMs, truncated: recap.truncated, busiest };
}
