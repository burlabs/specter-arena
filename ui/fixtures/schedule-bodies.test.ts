import { describe, expect, it } from 'vitest';
import { parseSchedule } from '../src/patrols/schedule.ts';
import { statusOf } from '../src/patrols/status.ts';
import type { PatrolStatus } from '../src/patrols/status.ts';
import { SCHEDULE_PATH } from '../src/host/paths.ts';
import { DECLARED_API, createFixtureClient } from './app-sdk.ts';
import { SECRET_FIXTURE_TEXT, scheduleJobs, setScheduleScenario } from './schedule-bodies.ts';

describe('schedule fixture', () => {
  it('covers every row of the status table (FP-67-AC07) and every status', () => {
    const patrols = parseSchedule({ jobs: scheduleJobs() });
    expect(patrols.length).toBeGreaterThanOrEqual(13);
    const byId = new Map(patrols.map((patrol) => [patrol.id, statusOf(patrol, 0)]));
    const expected: Record<string, PatrolStatus> = {
      'job-running': 'running',
      'job-paused': 'resting',
      'job-done': 'done',
      'job-lost': 'lost',
      'job-held-usage': 'held',
      'job-held-signin': 'held',
      'job-down': 'down',
      'job-down-once-new': 'down',
      'job-never': 'resting',
      'job-watch': 'on-watch',
      'job-fresh': 'on-watch',
      'job-unknown': 'unknown',
      'job-old-1': 'down',
      'job-old-2': 'down',
      'job-secret': 'on-watch',
    };
    expect(Object.fromEntries(byId)).toEqual(expected);
    expect(new Set(byId.values())).toEqual(new Set(['running', 'resting', 'done', 'lost', 'held', 'down', 'on-watch', 'unknown']));
  });

  it('carries secret-looking text that the parsed patrols never hold (FP-67-AC05)', () => {
    expect(JSON.stringify(scheduleJobs())).toContain(SECRET_FIXTURE_TEXT);
    expect(JSON.stringify(parseSchedule({ jobs: scheduleJobs() }))).not.toContain(SECRET_FIXTURE_TEXT);
  });

  it('answers GET with the jobs, refuses with 403 in the refused scenario, and leaves other paths alone', async () => {
    const client = createFixtureClient(DECLARED_API);
    const ok = (await client.get(SCHEDULE_PATH)) as Response;
    expect(((await ok.json()) as { jobs: unknown[] }).jobs.length).toBeGreaterThanOrEqual(13);
    setScheduleScenario('refused');
    expect(((await client.get(SCHEDULE_PATH)) as Response).status).toBe(403);
    setScheduleScenario('empty');
    expect(((await (await client.get(SCHEDULE_PATH) as Response).json()) as { jobs: unknown[] }).jobs).toEqual([]);
    setScheduleScenario('broken');
    expect(parseSchedule(await ((await client.get(SCHEDULE_PATH)) as Response).json())).toHaveLength(1);
  });

  it('is permitted only for the exact path', async () => {
    const client = createFixtureClient(DECLARED_API);
    await expect(client.get(`${SCHEDULE_PATH}/job-1`)).rejects.toThrow('not permitted');
  });
});
