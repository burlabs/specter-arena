// @vitest-environment node
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const dir = fileURLToPath(new URL('.', import.meta.url));
const sources = readdirSync(dir)
  .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
  .map((file) => ({ file, text: readFileSync(`${dir}${file}`, 'utf8') }));
const code = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

const FORBIDDEN: ReadonlyArray<[string, RegExp]> = [
  ['postJson', /postJson/],
  ['.post(', /\.post\(/],
  ['fetch(', /\bfetch\(/],
  ['XMLHttpRequest', /XMLHttpRequest/],
  ['sendBeacon', /sendBeacon/],
  ['localStorage', /localStorage/],
  ['sessionStorage', /sessionStorage/],
  ['indexedDB', /indexedDB/],
  ['console', /\bconsole\./],
  ['Math.random', /Math\.random/],
  ['requestAnimationFrame', /requestAnimationFrame/],
  ['dangerouslySetInnerHTML', /dangerouslySetInnerHTML/],
];

describe('patrols source guards (FP-67-AC03, FP-67-AC04)', () => {
  it('reads the patrols folder', () => {
    expect(sources.length).toBeGreaterThan(4);
  });

  it.each(FORBIDDEN)('contains no %s', (_name, pattern) => {
    expect(sources.filter(({ text }) => pattern.test(code(text))).map(({ file }) => file)).toEqual([]);
  });

  it('uses SCHEDULE_PATH in one file, which reads it with getJson only', () => {
    const users = sources.filter(({ text }) => /SCHEDULE_PATH/.test(code(text)));
    expect(users.map(({ file }) => file)).toEqual(['useSchedule.ts']);
    expect(code(users[0]?.text ?? '')).toMatch(/getJson<unknown>\(SCHEDULE_PATH\)/);
  });

  it('imports nothing from the fixtures', () => {
    expect(sources.filter(({ text }) => /fixtures/.test(code(text))).map(({ file }) => file)).toEqual([]);
  });

  it('is the only place in ui/src that names the schedule path', () => {
    const root = fileURLToPath(new URL('..', import.meta.url));
    const hits: string[] = [];
    const walk = (folder: string): void => {
      for (const entry of readdirSync(folder, { withFileTypes: true })) {
        const path = `${folder}${entry.name}`;
        if (entry.isDirectory()) walk(`${path}/`);
        else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) && /SCHEDULE_PATH|\/api\/crons/.test(readFileSync(path, 'utf8'))) hits.push(path.slice(root.length));
      }
    };
    walk(root);
    expect(hits.sort()).toEqual(['host/index.ts', 'host/paths.ts', 'patrols/useSchedule.ts']);
  });
});
