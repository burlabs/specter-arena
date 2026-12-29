// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv';
import { describe, expect, it } from 'vitest';
import { isTaskItem } from '../tasks/model.ts';
import {
  ASSIGNED_BY,
  HERO_IDS,
  HEROES_ITEM_KEYS,
  HEROES_KEYS,
  API_ERROR_KEYS,
  ATTEMPT_CONDITION_KEYS,
  ATTEMPT_ITEM_KEYS,
  ATTEMPTS_ACTIVITY_KEYS,
  ATTEMPTS_KEYS,
  ATTEMPTS_WINDOW_KEYS,
  PAGE_KEYS,
  PORTRAIT_ASSET_KEYS,
  READY_KEYS,
  ROSTER_AVATAR_KEYS,
  ROSTER_COLLECTOR_KEYS,
  ROSTER_CONDITION_KEYS,
  ROSTER_COVERAGE_KEYS,
  ROSTER_ITEM_KEYS,
  ROSTER_ITEM_V2_KEYS,
  ROSTER_KEYS,
  ROSTER_NOTE_KEYS,
  ROSTER_SIGNALS_KEYS,
  ROSTER_TOKEN_READING_KEYS,
  ROSTER_V2_KEYS,
  HEROES_V2_ITEM_KEYS,
  HEROES_V2_KEYS,
  ROSTER_WORKERS_KEYS,
  SCENE_ASSET_KEYS,
  SPECTER_KEYS,
  SPECTER_V3_KEYS,
  SPECTER_V4_KEYS,
  SPECTERS_V3_KEYS,
  SPECTERS_V4_KEYS,
  SPECTERS_KEYS,
  WORK_ATTEMPT_KEYS,
  WORK_CONTRIBUTOR_KEYS,
  WORK_DECISION_KEYS,
  WORK_ITEMS_KEYS,
  WORK_ITEMS_V2_KEYS,
  WORK_LIST_ITEM_KEYS,
  WORK_ITEM_KEYS,
  WORK_MILESTONE_KEYS,
  WORK_PROGRESS_KEYS,
  WORK_REVIEW_KEYS,
  XP_ENTRY_KEYS,
  XP_HISTORY_KEYS,
  XP_SUMMARIES_KEYS,
  XP_SUMMARIES_PAGED_KEYS,
  XP_SUMMARIES_TASK_VIEW_KEYS,
  XP_SUMMARY_KEYS,
  XP_SUMMARY_TASK_VIEW_KEYS,
  RECAP_COVERAGE_KEYS,
  RECAP_KEYS,
  WAIT_ITEM_KEYS,
  WAITS_KEYS,
  WARBANDS_KEYS,
  WARBAND_MEMBER_KEYS,
  TRACKING_ITEM_KEYS,
  TRACKING_KEYS,
  RECAP_SPAN_KEYS,
  TASK_ITEM_KEYS,
  TASKS_KEYS,
  DATA_LIFECYCLE_KEYS,
  DATA_RETENTION_KEYS,
  DATA_PREVIEW_KEYS,
  DATA_RUN_KEYS,
  DATA_DELETED_KEYS,
  DATA_EXPORT_FILE_KEYS,
  DATA_UPLOADS_KEYS,
  COLLECTOR_CONTROL_KEYS,
} from './types.ts';
import type {
  ApiErrorV1,
  AttemptItemV1,
  AttemptsV1,
  PageV1,
  PortraitAssetV1,
  SceneAssetV1,
  ReadyV1,
  RosterItemV1,
  RosterV1,
  SpecterV2,
  SpectersV2,
  SpecterV3,
  SpectersV3,
  WorkItemV1,
  WorkItemsV1,
  XpHistoryV1,
  XpSummariesV1,
  XpSummaryV1,
  XpSummaryV2,
  XpSummariesV3,
  TaskItemV1,
  RecapV1,
  TasksV1,
  WaitItemV1,
  WaitsV1,
  WarbandMemberV1,
  WarbandsV1,
  TrackingV1,
} from './types.ts';

// The wire schemas and their shared cases live outside ui/src and backend/specter_arena, so
// neither coverage scope sees them. backend/tests/test_contracts.py runs the same cases.
const contractsDir = fileURLToPath(new URL('../../../contracts/', import.meta.url));
const schemasDir = `${contractsDir}schemas/`;

interface CaseEntry {
  file: string;
  valid: boolean;
  instancePath?: string;
}

const readJson = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'));

const schemaFiles = readdirSync(schemasDir)
  .filter((name) => name.endsWith('.schema.json'))
  .sort();

// One registry holds every schema, so a schema from another owner can $ref by $id.
const ajv = new Ajv({ strict: true });
for (const name of schemaFiles) ajv.addSchema(readJson(`${schemasDir}${name}`) as object);

/** Parse failure counts as invalid, like NaN in Python: both languages must reject it. */
function parseCase(path: string): { ok: true; value: unknown } | { ok: false } {
  try {
    return { ok: true, value: readJson(path) };
  } catch {
    return { ok: false };
  }
}

describe.each(schemaFiles)('contract %s', (schemaFile) => {
  const match = /^(?<name>[a-z][a-z0-9-]*)\.v(?<major>[1-9][0-9]*)\.schema\.json$/.exec(schemaFile);
  if (match?.groups === undefined) throw new Error(`${schemaFile}: unexpected schema file name`);
  const { name, major } = match.groups;
  const caseDir = `${contractsDir}cases/${name}/v${major}/`;
  const entries = readJson(`${caseDir}cases.json`) as CaseEntry[];
  const validate = ajv.getSchema(`urn:specter-arena:contract:${name}:v${major}`);

  it('is registered under its urn $id', () => {
    expect(validate).toBeDefined();
  });

  it('lists at least one valid and one invalid case', () => {
    expect(entries.some((entry) => entry.valid)).toBe(true);
    expect(entries.some((entry) => !entry.valid)).toBe(true);
  });

  it.each(entries)('$file', (entry) => {
    const parsed = parseCase(`${caseDir}${entry.file}`);
    if (!parsed.ok) {
      expect(entry.valid).toBe(false);
      expect(entry.instancePath).toBeUndefined();
      return;
    }
    const ok = validate?.(parsed.value) === true;
    expect(ok).toBe(entry.valid);
    if (!ok && entry.instancePath !== undefined) {
      // Only the first error's JSON Pointer is compared: keywords and messages differ per library.
      expect(validate?.errors?.[0]?.instancePath).toBe(entry.instancePath);
    }
  });
});

interface TypedSchema {
  readonly schema: string;
  /** Major version of the schema file; 1 when omitted. */
  readonly version?: number;
  /** Path to a nested object schema inside the file, e.g. ['properties', 'condition']. */
  readonly path: readonly string[];
  readonly keys: Record<string, true>;
}

const TYPED: readonly TypedSchema[] = [
  { schema: 'api-error', path: [], keys: API_ERROR_KEYS },
  { schema: 'page', path: [], keys: PAGE_KEYS },
  { schema: 'ready', path: [], keys: READY_KEYS },
  { schema: 'roster-item', path: [], keys: ROSTER_ITEM_KEYS },
  { schema: 'roster-item', path: ['properties', 'avatar'], keys: ROSTER_AVATAR_KEYS },
  { schema: 'roster-item', path: ['properties', 'condition'], keys: ROSTER_CONDITION_KEYS },
  { schema: 'roster-item', path: ['properties', 'condition', 'properties', 'signals'], keys: ROSTER_SIGNALS_KEYS },
  { schema: 'roster-item', path: ['properties', 'coverage'], keys: ROSTER_COVERAGE_KEYS },
  { schema: 'roster-item', path: ['properties', 'workers'], keys: ROSTER_WORKERS_KEYS },
  { schema: 'roster', path: [], keys: ROSTER_KEYS },
  { schema: 'roster-item', version: 2, path: [], keys: ROSTER_ITEM_V2_KEYS },
  { schema: 'roster-item', version: 2, path: ['properties', 'tokenReading'], keys: ROSTER_TOKEN_READING_KEYS },
  { schema: 'roster', version: 2, path: [], keys: ROSTER_V2_KEYS },
  { schema: 'roster', path: ['properties', 'collector'], keys: ROSTER_COLLECTOR_KEYS },
  { schema: 'roster', path: ['properties', 'notes', 'items'], keys: ROSTER_NOTE_KEYS },
  { schema: 'attempt-item', path: [], keys: ATTEMPT_ITEM_KEYS },
  { schema: 'attempt-item', path: ['properties', 'condition'], keys: ATTEMPT_CONDITION_KEYS },
  { schema: 'attempts', path: [], keys: ATTEMPTS_KEYS },
  { schema: 'attempts', path: ['properties', 'activity'], keys: ATTEMPTS_ACTIVITY_KEYS },
  { schema: 'attempts', path: ['definitions', 'window'], keys: ATTEMPTS_WINDOW_KEYS },
  { schema: 'portrait-asset', path: [], keys: PORTRAIT_ASSET_KEYS },
  { schema: 'scene-asset', path: [], keys: SCENE_ASSET_KEYS },
  { schema: 'specter', version: 2, path: [], keys: SPECTER_KEYS },
  { schema: 'specters', version: 2, path: [], keys: SPECTERS_KEYS },
  { schema: 'specter', version: 3, path: [], keys: SPECTER_V3_KEYS },
  { schema: 'specters', version: 3, path: [], keys: SPECTERS_V3_KEYS },
  { schema: 'heroes', path: [], keys: HEROES_KEYS },
  { schema: 'heroes', path: ['properties', 'items', 'items'], keys: HEROES_ITEM_KEYS },
  { schema: 'specter', version: 4, path: [], keys: SPECTER_V4_KEYS },
  { schema: 'specters', version: 4, path: [], keys: SPECTERS_V4_KEYS },
  { schema: 'heroes', version: 2, path: [], keys: HEROES_V2_KEYS },
  { schema: 'heroes', version: 2, path: ['properties', 'items', 'items'], keys: HEROES_V2_ITEM_KEYS },
  { schema: 'work-item', path: [], keys: WORK_ITEM_KEYS },
  { schema: 'work-item', path: ['properties', 'attempts', 'items'], keys: WORK_ATTEMPT_KEYS },
  { schema: 'work-item', path: ['properties', 'contributors', 'items'], keys: WORK_CONTRIBUTOR_KEYS },
  { schema: 'work-item', path: ['properties', 'milestones', 'items'], keys: WORK_MILESTONE_KEYS },
  { schema: 'work-item', path: ['properties', 'progress'], keys: WORK_PROGRESS_KEYS },
  { schema: 'work-item', path: ['properties', 'review'], keys: WORK_REVIEW_KEYS },
  { schema: 'work-item', path: ['properties', 'decisions', 'items'], keys: WORK_DECISION_KEYS },
  { schema: 'work-items', path: [], keys: WORK_ITEMS_KEYS },
  { schema: 'work-list-item', path: [], keys: WORK_LIST_ITEM_KEYS },
  { schema: 'work-items', version: 2, path: [], keys: WORK_ITEMS_V2_KEYS },
  { schema: 'xp-summary', path: [], keys: XP_SUMMARY_KEYS },
  { schema: 'xp-summaries', path: [], keys: XP_SUMMARIES_KEYS },
  { schema: 'xp-summaries', version: 2, path: [], keys: XP_SUMMARIES_PAGED_KEYS },
  { schema: 'xp-summary', version: 2, path: [], keys: XP_SUMMARY_TASK_VIEW_KEYS },
  { schema: 'xp-summaries', version: 3, path: [], keys: XP_SUMMARIES_TASK_VIEW_KEYS },
  { schema: 'task-item', path: [], keys: TASK_ITEM_KEYS },
  { schema: 'tasks', path: [], keys: TASKS_KEYS },
  { schema: 'recap', path: [], keys: RECAP_KEYS },
  { schema: 'recap', path: ['properties', 'coverage'], keys: RECAP_COVERAGE_KEYS },
  { schema: 'recap', path: ['properties', 'coverage', 'properties', 'spans', 'items'], keys: RECAP_SPAN_KEYS },
  { schema: 'wait-item', path: [], keys: WAIT_ITEM_KEYS },
  { schema: 'waits', path: [], keys: WAITS_KEYS },
  { schema: 'warband-member', path: [], keys: WARBAND_MEMBER_KEYS },
  { schema: 'warbands', path: [], keys: WARBANDS_KEYS },
  { schema: 'tracking', path: [], keys: TRACKING_KEYS },
  { schema: 'tracking', path: ['properties', 'items', 'items'], keys: TRACKING_ITEM_KEYS },
  { schema: 'xp-history', path: [], keys: XP_HISTORY_KEYS },
  { schema: 'xp-history', path: ['properties', 'items', 'items'], keys: XP_ENTRY_KEYS },
  { schema: 'data-lifecycle', path: [], keys: DATA_LIFECYCLE_KEYS },
  { schema: 'data-lifecycle', path: ['properties', 'retention'], keys: DATA_RETENTION_KEYS },
  { schema: 'data-lifecycle', path: ['properties', 'preview', 'oneOf', '1'], keys: DATA_PREVIEW_KEYS },
  { schema: 'data-lifecycle', path: ['properties', 'uploads'], keys: DATA_UPLOADS_KEYS },
  { schema: 'data-lifecycle', path: ['definitions', 'run'], keys: DATA_RUN_KEYS },
  { schema: 'data-lifecycle', path: ['definitions', 'run', 'properties', 'deleted'], keys: DATA_DELETED_KEYS },
  { schema: 'data-lifecycle', path: ['definitions', 'export'], keys: DATA_EXPORT_FILE_KEYS },
  { schema: 'collector-control', path: [], keys: COLLECTOR_CONTROL_KEYS },
];
/** Schemas with no TypeScript reader. A schema in neither list fails the test below. */
const BACKEND_ONLY = ['bot-binding', 'observation', 'quarantine-record'];
/** Contracts PA-2 retired: the v1 identity files stay for history and have no TypeScript reader. */
const RETIRED = ['specter-profile', 'summoning'];

describe('hand-written types', () => {
  const nested = (entry: TypedSchema): { properties: Record<string, unknown>; required: string[] } =>
    entry.path.reduce<unknown>(
      (node, key) => (node as Record<string, unknown>)[key],
      readJson(`${schemasDir}${entry.schema}.v${entry.version ?? 1}.schema.json`),
    ) as { properties: Record<string, unknown>; required: string[] };

  it.each(TYPED)('$schema $path names exactly the schema properties, all required', (entry) => {
    const node = nested(entry);
    expect(Object.keys(entry.keys).sort()).toEqual(Object.keys(node.properties).sort());
    expect([...node.required].sort()).toEqual(Object.keys(node.properties).sort());
  });

  it('covers every schema file', () => {
    const typed = new Set(TYPED.map((entry) => entry.schema));
    const names = schemaFiles.map((file) => file.replace(/\.v\d+\.schema\.json$/, ''));
    expect(names.filter((name) => !typed.has(name) && !BACKEND_ONLY.includes(name) && !RETIRED.includes(name))).toEqual([]);
    expect(BACKEND_ONLY.filter((name) => !names.includes(name))).toEqual([]);
  });

  it('accept values the schemas accept', () => {
    const error: ApiErrorV1 = { contractVersion: 1, error: 'unauthorized' };
    const page: PageV1 = { contractVersion: 1, items: [{ id: 'a' }], nextCursor: null };
    const ready: ReadyV1 = { contractVersion: 1, status: 'not-ready', store: 'migrating', storeVersion: null, latestVersion: 1 };
    const item: RosterItemV1 = {
      contractVersion: 1,
      bindingId: 'bnd_fake',
      displayName: null,
      avatar: null,
      presence: 'absent',
      condition: {
        state: 'unknown',
        reasonCode: 'never-observed',
        basis: null,
        sourceTimeMs: null,
        observedAtMs: null,
        signals: { needsInput: null, hasOptions: null, pendingApproval: null, waitingForInput: null },
      },
      coverage: { state: 'unknown', sinceMs: null, reasonCode: null, openGapCount: 0 },
      lastObservedAtMs: null,
      workers: { running: 0, seen: 0, unknown: 0 },
    };
    const roster: RosterV1 = {
      contractVersion: 1,
      items: [item],
      nextCursor: null,
      rosterRevision: 0,
      collector: { state: 'running', reasonCode: null, sinceMs: null },
      notes: [{ code: 'cron-turns-not-observable', count: null }],
    };
    const attempt: AttemptItemV1 = {
      contractVersion: 1,
      attemptId: 'att_0a1b2c3d4e5f60718293a4b5',
      kind: 'worker',
      startedMs: 1760000005000,
      endedMs: null,
      endSignal: null,
      condition: { state: 'working', reasonCode: 'running' },
    };
    const window = {
      fromMs: 0,
      toMs: 86400000,
      windowMs: 86400000,
      observedFromMs: 0,
      coveredMs: 0,
      gapCount: 0,
      botTurnsStarted: 0,
      workersStarted: 1,
      sampleSize: 1,
      ended: 0,
      stillOpen: 1,
      unknown: 0,
    };
    const attempts: AttemptsV1 = {
      contractVersion: 1,
      bindingId: 'bnd_fake',
      items: [attempt],
      nextCursor: null,
      rosterRevision: 0,
      asOfMs: 86400000,
      activity: { last24h: window, last7d: { ...window, fromMs: 0, windowMs: 604800000, toMs: 604800000 } },
    };
    const asset: PortraitAssetV1 = {
      contractVersion: 1,
      assetId: 'ast_0a1b2c3d4e5f60718293a4b5',
      mediaType: 'image/png',
      width: 8,
      height: 8,
      byteLength: 70,
      origin: 'uploaded',
      label: 'A pale figure',
      dataBase64: null,
    };
    const sceneAsset: SceneAssetV1 = {
      contractVersion: 1,
      key: 'arena-map',
      mediaType: 'image/png',
      width: 1672,
      height: 941,
      sha256: '58cac8daa5aa13448f075e203648f43c677cec5ef69e55b2638d7c7340565f7d',
      byteLength: 70,
      dataBase64: 'iVBORw0KGgo=',
    };
    const specter: SpecterV2 = {
      contractVersion: 2,
      bindingId: 'bnd_0a1b2c3d4e5f60718293a4b5',
      version: 1,
      heroId: 'vell',
      ordinal: 2,
      displayName: 'Vell II',
      name: 'Vell',
      epithet: 'The caped one with the golden clasp',
      personality: 'Calm and a little formal.',
      appearance: 'Pale lavender, rounded ghost.',
      portrait: asset,
      avatarChosen: true,
      source: 'roster',
      createdAtMs: 1760000005000,
      updatedAtMs: 1760000005000,
    };
    const specters: SpectersV2 = { contractVersion: 2, items: [specter] };
    const specterV3: SpecterV3 = { ...specter, contractVersion: 3, assignedBy: 'picked' };
    const specterV3Auto: SpecterV3 = { ...specterV3, assignedBy: 'auto' };
    const specterV3Random: SpecterV3 = { ...specterV3, assignedBy: 'random' };
    const specters3: SpectersV3 = { contractVersion: 3, items: [specterV3], unassignedBindingIds: ['bnd_1a1b2c3d4e5f60718293a4b5'] };
    const bindingId = 'bnd_0a1b2c3d4e5f60718293a4b5';
    const workItem: WorkItemV1 = {
      contractVersion: 1,
      workId: 'wrk_0a1b2c3d4e5f60718293a4b5',
      parentId: null,
      title: 'Migrate the nightly report',
      acceptanceCondition: 'The report runs on the new host.',
      rewardable: true,
      bountyXp: 100,
      policyVersion: 'xp-policy-1',
      state: 'awaiting-review',
      version: 3,
      createdAtMs: 1760000005000,
      updatedAtMs: 1760000006000,
      attempts: [
        { attemptId: 'att_0a1b2c3d4e5f60718293a4b5', bindingId, kind: 'worker', startedMs: 1760000000000, endedMs: 1760000004000, endSignal: 'row-idle', ended: true, present: true },
      ],
      contributors: [{ bindingId, attemptCount: 1, xpNet: 0 }],
      milestones: [
        { position: 1, label: 'Copy the query', doneAtMs: 1760000004000 },
        { position: 2, label: 'Check the totals', doneAtMs: null },
      ],
      progress: { done: 1, total: 2 },
      evidenceRevision: '0a1b2c3d4e5f60718293a4b5',
      childCount: 0,
      childrenAccepted: 0,
      review: { canAccept: true, blockers: [] },
      decisions: [
        { decisionId: 'dec_0a1b2c3d4e5f60718293a4b5', seq: 1, action: 'submit', fromState: 'open', toState: 'awaiting-review', actor: 'app-owner', atMs: 1760000006000, note: null, evidenceRevision: null },
      ],
    };
    const unknownProgress: WorkItemV1 = { ...workItem, milestones: [], progress: null };
    const workItems: WorkItemsV1 = { contractVersion: 1, items: [workItem, unknownProgress], nextCursor: null, asOfMs: 1760000007000 };
    const xpSummary: XpSummaryV1 = {
      contractVersion: 1,
      bindingId,
      totalXp: 150,
      level: 2,
      levelTableVersion: 'levels-1',
      levelFloorXp: 100,
      nextLevelXp: 250,
      acceptedWorkCount: 2,
      policyVersion: 'xp-policy-1',
    };
    const xpSummaries: XpSummariesV1 = { contractVersion: 1, items: [xpSummary], asOfMs: 1760000007000 };
    const xpHistory: XpHistoryV1 = {
      contractVersion: 1,
      bindingId,
      summary: xpSummary,
      items: [
        { entryId: 'xpe_0a1b2c3d4e5f60718293a4b5', workId: workItem.workId, workTitle: workItem.title, kind: 'correction', amount: -100, policyVersion: 'xp-policy-1', decisionId: 'dec_0a1b2c3d4e5f60718293a4b5', createdAtMs: 1760000008000 },
      ],
      nextCursor: null,
      asOfMs: 1760000009000,
    };
    const accepted = [
      ['api-error', error],
      ['page', page],
      ['ready', ready],
      ['roster-item', item],
      ['roster', roster],
      ['attempt-item', attempt],
      ['attempts', attempts],
      ['portrait-asset', asset],
      ['scene-asset', sceneAsset],
      ['work-item', workItem],
      ['work-item', unknownProgress],
      ['work-items', workItems],
      ['xp-summary', xpSummary],
      ['xp-summaries', xpSummaries],
      ['xp-history', xpHistory],
    ] as const;
    const xpSummaryV2: XpSummaryV2 = { ...xpSummary, contractVersion: 2, creditedTaskCount: 3, policyVersion: 'xp-policy-2' };
    const xpSummariesV3: XpSummariesV3 = { contractVersion: 3, items: [xpSummaryV2], nextCursor: null, asOfMs: 1760000007000 };
    const task: TaskItemV1 = {
      contractVersion: 1,
      taskId: 'tsk_0a1b2c3d4e5f60718293a4b5',
      bindingId: 'bnd_0a1b2c3d4e5f60718293a4b5',
      attemptId: 'att_0a1b2c3d4e5f60718293a4b5',
      kind: 'worker',
      state: 'credited',
      attemptState: 'ended',
      closeReason: 'clean-end',
      startedAtMs: 1760000000000,
      endedAtMs: 1760000300000,
      closedAtMs: 1760000330000,
      updatedAtMs: 1760000330000,
      runMs: 300000,
      sizeClass: 'medium',
      xpCredited: 12,
      policyVersion: 'xp-policy-2',
    };
    const open: TaskItemV1 = { ...task, state: 'open', attemptState: 'working', closeReason: null, endedAtMs: null, closedAtMs: null, runMs: 90000, sizeClass: 'small', xpCredited: null };
    const tasks: TasksV1 = { contractVersion: 1, items: [task, open], nextCursor: null, asOfMs: 1760000400000 };
    expect(ajv.getSchema('urn:specter-arena:contract:xp-summary:v2')?.(xpSummaryV2)).toBe(true);
    expect(ajv.getSchema('urn:specter-arena:contract:xp-summaries:v3')?.(xpSummariesV3)).toBe(true);
    expect(ajv.getSchema('urn:specter-arena:contract:task-item:v1')?.(task)).toBe(true);
    expect(ajv.getSchema('urn:specter-arena:contract:task-item:v1')?.(open)).toBe(true);
    expect(ajv.getSchema('urn:specter-arena:contract:tasks:v1')?.(tasks)).toBe(true);
    const recap: RecapV1 = {
      contractVersion: 1,
      asOfMs: 1760000400000,
      fromMs: 1760000000000,
      toMs: 1760000400000,
      tasks: [task, open],
      taskCap: 1000,
      truncated: false,
      omittedCount: 0,
      coverage: {
        firstRunMs: 1759999000000,
        purgeHorizonMs: null,
        spans: [
          { fromMs: 1760000000000, toMs: 1760000200000, state: 'covered', reason: 'collecting' },
          { fromMs: 1760000200000, toMs: 1760000400000, state: 'not-collected', reason: 'paused' },
        ],
      },
    };
    expect(ajv.getSchema('urn:specter-arena:contract:recap:v1')?.(recap)).toBe(true);
    const wait: WaitItemV1 = {
      contractVersion: 1,
      waitId: 'wai_0123456789abcdef01234567',
      bindingId: 'bnd_0123456789abcdef01234567',
      source: 'helper',
      reasonCode: 'approval-pending',
      startedMs: 1760000000000,
      endedMs: null,
      gapOverlap: false,
      chatKey: 'chat-4-1794779970',
    };
    const waits: WaitsV1 = { contractVersion: 1, asOfMs: 1760000400000, items: [wait, { ...wait, waitId: 'wai_0123456789abcdef01234568', source: 'bot', reasonCode: 'question-pending', endedMs: 1760000300000, chatKey: 'member-x' }], truncated: false, unknownCount: 1 };
    expect(ajv.getSchema('urn:specter-arena:contract:wait-item:v1')?.(wait)).toBe(true);
    expect(ajv.getSchema('urn:specter-arena:contract:waits:v1')?.(waits)).toBe(true);
    const member: WarbandMemberV1 = { contractVersion: 1, memberId: 'att_0123456789abcdef01234567', bindingId: 'bnd_0123456789abcdef01234567', state: 'resting', sinceMs: 1760000000000 };
    const warbands: WarbandsV1 = { contractVersion: 1, asOfMs: 1760000400000, items: [member, { ...member, memberId: 'att_0123456789abcdef01234568', state: 'working', sinceMs: null }], truncated: false };
    expect(ajv.getSchema('urn:specter-arena:contract:warband-member:v1')?.(member)).toBe(true);
    expect(ajv.getSchema('urn:specter-arena:contract:warbands:v1')?.(warbands)).toBe(true);
    const tracking: TrackingV1 = { contractVersion: 1, asOfMs: 1760000400000, truncated: false, items: [{ bindingId: 'bnd_0123456789abcdef01234567', displayName: null, tracked: false, sinceMs: 1760000000000, goneFromCrew: true }] };
    expect(ajv.getSchema('urn:specter-arena:contract:tracking:v1')?.(tracking)).toBe(true);
    for (const [name, value] of accepted) {
      expect(ajv.getSchema(`urn:specter-arena:contract:${name}:v1`)?.(value)).toBe(true);
    }
    expect(ajv.getSchema('urn:specter-arena:contract:specter:v2')?.(specter)).toBe(true);
    expect(ajv.getSchema('urn:specter-arena:contract:specters:v2')?.(specters)).toBe(true);
    for (const value of [specterV3, specterV3Auto, specterV3Random]) {
      expect(ajv.getSchema('urn:specter-arena:contract:specter:v3')?.(value)).toBe(true);
    }
    expect(ajv.getSchema('urn:specter-arena:contract:specters:v3')?.(specters3)).toBe(true);
  });
});

describe('$ref forms the contracts rely on', () => {
  it('resolves a fragment $ref to another schema definition', () => {
    const local = new Ajv({ strict: true });
    for (const name of schemaFiles) local.addSchema(readJson(`${schemasDir}${name}`) as object);
    const validate = local.compile({
      $id: 'urn:specter-arena:contract:fragment-probe:v1',
      type: 'object',
      properties: { id: { $ref: 'urn:specter-arena:contract:bot-binding:v1#/definitions/bindingId' } },
      required: ['id'],
      additionalProperties: false,
    });
    expect(validate({ id: 'bnd_0a1b2c3d' })).toBe(true);
    expect(validate({ id: 'not an id!' })).toBe(false);
    expect(validate({ id: 7 })).toBe(false);
  });
});

describe('PA-2 identity contracts', () => {
  it('HERO_IDS equals the heroId enum of specter.v4, and ASSIGNED_BY its assignedBy enum', () => {
    const schema = readJson(`${schemasDir}specter.v4.schema.json`) as {
      properties: { heroId: { enum: string[] }; assignedBy: { enum: string[] } };
    };
    expect([...HERO_IDS]).toEqual(schema.properties.heroId.enum);
    expect([...ASSIGNED_BY]).toEqual(schema.properties.assignedBy.enum);
  });

  it('the retired specter.v2 and specter.v3 enums are the first eleven hero ids', () => {
    for (const file of ['specter.v2', 'specter.v3']) {
      const schema = readJson(`${schemasDir}${file}.schema.json`) as { properties: { heroId: { enum: string[] } } };
      expect(HERO_IDS.filter((id) => id !== 'vi')).toEqual(schema.properties.heroId.enum);
    }
  });

  it('the v4 and heroes v2 contracts say FROZEN in OWNERS.md and the retired majors say RETIRED', () => {
    const owners = readFileSync(`${contractsDir}OWNERS.md`, 'utf8');
    const row = (name: string, version: number) => owners.split('\n').find((line) => line.startsWith(`| \`${name}\` | ${version} |`)) ?? '';
    for (const name of ['specter', 'specters']) expect(row(name, 4)).toContain('| FROZEN |');
    expect(row('heroes', 2)).toContain('| FROZEN |');
    for (const name of ['specter-profile', 'specter', 'specters', 'summoning']) expect(row(name, 1)).toContain('| RETIRED |');
    for (const name of ['specter', 'specters']) for (const version of [2, 3]) expect(row(name, version)).toContain('| RETIRED |');
    expect(row('heroes', 1)).toContain('| RETIRED |');
  });
});

describe('task parser against the shared task-item cases', () => {
  const dir = `${contractsDir}cases/task-item/v1/`;
  const entries = readJson(`${dir}cases.json`) as CaseEntry[];

  it.each(entries)('$file is read as the schema reads it', (entry) => {
    const parsed = parseCase(`${dir}${entry.file}`);
    if (!parsed.ok) return;
    expect(isTaskItem(parsed.value)).toBe(entry.valid);
  });
});
