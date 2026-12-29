import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (/** @type {string} */ path) => readFileSync(`${root}${path}`, 'utf8');
const guide = read('AGENTS.md');
/** Every bot loads the file in every session, so it stays short. */
const MAX_BYTES = 6_200;

/** @param {string} text @returns {string[]} the npm scripts it names that package.json lacks */
export function missingScripts(text) {
  const { scripts } = JSON.parse(read('package.json'));
  return [...text.matchAll(/npm (?:run )?(?:-s )?([a-z][a-z0-9:-]*)/g)].map((match) => match[1] ?? '').filter((name) => name !== 'ci' && !(name in scripts));
}

/** @param {string} text @returns {string[]} the repository paths in backticks or commands that git does not track */
export function missingPaths(text) {
  const tracked = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).split('\n');
  const paths = [...text.matchAll(/(?:\.github|\.kiro|backend|contracts|docs|infra|scripts|spec|tests|ui)\/[\w./*-]*/g)].map((match) => match[0].replace(/\.$/, ''));
  return paths.filter((path) => {
    const pattern = new RegExp(`^${path.replace(/[.]/g, '\\.').replace(/\*/g, '[^/]*')}${path.endsWith('/') ? '' : '$'}`);
    return !tracked.some((file) => pattern.test(file));
  });
}

test('AGENTS.md names only npm scripts and paths that exist', () => {
  assert.deepEqual(missingScripts(guide), []);
  assert.deepEqual(missingPaths(guide), []);
});

test('the check finds a renamed script and a moved path', () => {
  assert.deepEqual(missingScripts('`npm run no-such-script`'), ['no-such-script']);
  assert.deepEqual(missingPaths('`ui/src/no-such-file.ts`'), ['ui/src/no-such-file.ts']);
});

test('AGENTS.md stays short, and CLAUDE.md only imports it', () => {
  assert.ok(Buffer.byteLength(guide) <= MAX_BYTES, `AGENTS.md is over ${MAX_BYTES} bytes: move detail to the file it is about`);
  assert.equal(read('CLAUDE.md').trim(), '@AGENTS.md');
});
