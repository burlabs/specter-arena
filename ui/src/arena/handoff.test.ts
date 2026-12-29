// @vitest-environment node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CREW_HANDOFFS, HANDOFF_LIMIT_NOTE } from './handoff';

interface RouteRecord {
  id: string;
  path: string | null;
  state: string;
}

const record = JSON.parse(readFileSync(fileURLToPath(new URL('../../../docs/compatibility/handoff-routes.json', import.meta.url)), 'utf8')) as {
  hostVersion: string;
  routes: RouteRecord[];
};

describe('CREW_HANDOFFS', () => {
  it('holds exactly one entry, the Bots page', () => {
    expect(CREW_HANDOFFS.map((handoff) => handoff.id)).toEqual(['open-bots']);
    expect(CREW_HANDOFFS[0]?.label).toBe('Open Bots in Crew');
    expect(CREW_HANDOFFS[0]?.buildHref()).toBe('/members');
  });

  it('lists only ids that the compatibility record marks allowed, with the same path', () => {
    for (const handoff of CREW_HANDOFFS) {
      const row = record.routes.find((route) => route.id === handoff.id);
      expect(row?.state).toBe('allowed');
      expect(row?.path).toBe(handoff.buildHref());
    }
    expect(record.hostVersion).toBe('0.12.2');
  });

  it('points at an evidence file that exists', () => {
    for (const handoff of CREW_HANDOFFS) {
      const file = handoff.evidencePath.split('#')[0] ?? '';
      expect(() => readFileSync(fileURLToPath(new URL(`../../../${file}`, import.meta.url)), 'utf8')).not.toThrow();
    }
  });

  it('never offers a route to a specific chat, approval or name', () => {
    for (const row of record.routes.filter((route) => route.state !== 'allowed' || route.id === 'open-bot-chat')) {
      expect(CREW_HANDOFFS.some((handoff) => handoff.id === row.id)).toBe(false);
    }
  });

  it('describes just the Bots link', () => {
    expect(HANDOFF_LIMIT_NOTE).toBe('Opens the Bots page in Crew.');
  });

  it('records open-bot-chat as allowed, with its evidence, host version and carrying contract (FP65-CI-03)', () => {
    const row = record.routes.find((route) => route.id === 'open-bot-chat') as (RouteRecord & { evidence?: string; hostVersion?: string; carriedBy?: string }) | undefined;
    expect(row?.state).toBe('allowed');
    expect(row?.path).toBe('/chat?sid=<chatKey>');
    expect(row?.carriedBy).toBe('wait-item.v1');
    expect(row?.hostVersion).toBe('0.17.0.6');
    expect(row?.evidence).toMatch(/automations_inventory\.py:538/);
    // The chat link is built per wait; the fixed list never carries it.
    expect(CREW_HANDOFFS.some((handoff) => handoff.id === 'open-bot-chat')).toBe(false);
  });
});
