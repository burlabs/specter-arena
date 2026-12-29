// @vitest-environment node
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { EMPTY_SNAPSHOT } from '../exchangePlanner';
import { buildSceneFrame } from './sceneFrame';

const frameDir = fileURLToPath(new URL('.', import.meta.url));
const srcDir = fileURLToPath(new URL('../..', import.meta.url));
/** Matches the words, not letters inside `export`. */
const CREDIT_OR_XP = /\bxp|[a-z]Xp|XP|[Cc]redit|[Rr]eward|[Aa]ward/;
const read = (path: string) => readFileSync(path, 'utf8');
const sourcesIn = (dir: string): { path: string; text: string }[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}${entry.name}`;
    if (entry.isDirectory()) return sourcesIn(`${path}/`);
    return /\.(tsx?|css)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [{ path, text: read(path) }] : [];
  });

describe('renderer boundary', () => {
  it('keeps three out of the domain model and the arena, and renderers out of the production tree', () => {
    const production = ['arena/', 'contracts/', 'observatory/', 'specters/', 'tasks/', 'work/', 'host/'].flatMap((folder) => sourcesIn(`${srcDir}${folder}`));
    expect(production.length).toBeGreaterThan(100);
    const offenders = production.filter(({ text }) => /from\s+['"]three(\/|['"])|import\s*\(\s*['"]three|\bTHREE\b|WebGLRenderer/.test(text)).map(({ path }) => path);
    expect(offenders).toEqual([]);
  });

  it('keeps the frame folder free of timers, polling, storage and requests', () => {
    const files = sourcesIn(frameDir);
    expect(files.length).toBeGreaterThanOrEqual(4);
    const hits = files.filter(({ text }) => /setInterval|setTimeout|requestAnimationFrame|fetch\(|XMLHttpRequest|localStorage|sessionStorage|postJson|\.post\(|Math\.random|Date\.now/.test(text)).map(({ path }) => path);
    expect(hits).toEqual([]);
  });

  it('exposes no credit or XP in a renderer interface', () => {
    const contract = read(`${frameDir}rendererContract.ts`);
    expect(contract).not.toMatch(CREDIT_OR_XP);
    expect(contract).toMatch(/onSelect/);
    expect(contract).toMatch(/onLifecycle/);
  });

  it('carries no credit or XP key anywhere in a built frame', () => {
    const keys = new Set<string>();
    const walk = (value: unknown): void => {
      if (value instanceof Map) value.forEach((entry, key) => (keys.add(String(key)), walk(entry)));
      else if (Array.isArray(value)) value.forEach(walk);
      else if (typeof value === 'object' && value !== null) for (const [key, entry] of Object.entries(value)) (keys.add(key), walk(entry));
    };
    const frame = buildSceneFrame({
      mode: 'live',
      generation: 0,
      model: { mode: 'FIXTURE', asOfMs: 1, specters: [{ bindingId: 'b', displayName: 'B', specterName: 'B', heroId: 'vell', portraitAssetId: null, condition: 'working', openAttemptIds: [], engagedWorkIds: ['t'], xpTotal: 9, level: 2, xpReading: 'ready', waitingReason: null }], enemies: [{ workId: 't', parentId: null, title: 'T', size: 'minion', state: 'credited', sizeClass: 'small', runMs: 1, progress: { kind: 'unknown' }, parts: null, blocked: false, engagedBy: ['b'], defeated: true, committedXp: 12 }], overflow: { enemies: 0, truncated: false }, coverage: { gaps: 0, unknownBots: 0 } },
      placement: { specters: new Map(), enemies: new Map() },
      selection: null,
      exchanges: EMPTY_SNAPSHOT,
      cues: [{ id: 'c', workId: 't', bindingId: 'b', committedXp: 12, durationMs: 1 }],
      clockMs: 0,
      animate: false,
    });
    walk(frame);
    expect([...keys].filter((key) => CREDIT_OR_XP.test(key))).toEqual([]);
  });
});
