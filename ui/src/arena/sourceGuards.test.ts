// @vitest-environment node
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const dir = fileURLToPath(new URL('.', import.meta.url));
const sources = readdirSync(dir)
  .filter((file) => /\.(tsx?|css)$/.test(file) && !/\.test\.tsx?$/.test(file))
  .map((file) => ({ file, text: readFileSync(`${dir}${file}`, 'utf8') }));

const FORBIDDEN: ReadonlyArray<[string, RegExp]> = [
  ['requestAnimationFrame', /requestAnimationFrame/],
  ['Math.random', /Math\.random/],
  ['postJson', /postJson/],
  ['.post(', /\.post\(/],
  ['fetch(', /\bfetch\(/],
  ['XMLHttpRequest', /XMLHttpRequest/],
  ['localStorage', /localStorage/],
  ['sessionStorage', /sessionStorage/],
  ['waiting on you', /waiting on you/i],
  ['tailwind', /tailwind/i],
  ['dangerouslySetInnerHTML', /dangerouslySetInnerHTML/],
  ['!important outside CSS', /!important/],
];

/** The recap clock is the one place an animation-frame loop is allowed: it needs the browser's own frame timing, and `useRecapPlayer.test.tsx` holds it to one loop. */
const ALLOWED_IN: Readonly<Record<string, readonly string[]>> = {
  requestAnimationFrame: ['useRecapPlayer.ts'],
  /** The Ultimate loader reads its static sprite sheets with GET so that it can free their pixels; it writes nothing, and `ultimateAssets.test.tsx` holds it to GET of `ui/ultimates/` files. */
  'fetch(': ['ultimateAssets.ts'],
};

describe('arena source guards', () => {
  it('reads the arena folder', () => {
    expect(sources.length).toBeGreaterThan(20);
  });

  it.each(FORBIDDEN)('contains no %s', (name, pattern) => {
    const hits = sources
      .filter(({ file, text }) => (name === '!important outside CSS' && file.endsWith('.css') ? false : pattern.test(text)))
      .map(({ file }) => file)
      .filter((file) => !(ALLOWED_IN[name] ?? []).includes(file));
    expect(hits).toEqual([]);
  });

  it('runs an animation-frame loop in the recap clock and nowhere else', () => {
    expect(sources.filter(({ text }) => /requestAnimationFrame/.test(text)).map(({ file }) => file)).toEqual(['useRecapPlayer.ts']);
  });

  it('imports nothing from the fixtures and nothing that writes', () => {
    const hits = sources.filter(({ text }) => /from '\.\.\/\.\.\/fixtures|specterPortraitPath/.test(text)).map(({ file }) => file);
    expect(hits).toEqual([]);
  });

  it('has no write hook, no work route and no manual review control anywhere in the arena (FP-22)', () => {
    expect(sources.filter(({ text }) => /useWorkActions|ReviewPanel|workPath|workListPath|WORK_PATH|api\/work|\.(?:decide|create|linkAttempt|setMilestone)\(/.test(text)).map(({ file }) => file)).toEqual([]);
    expect(sources.filter(({ text }) => /Accept work|Reject work|Reopen work|In-app acceptance/.test(text)).map(({ file }) => file)).toEqual([]);
  });

  it('reads tasks only through the two GET paths', () => {
    expect(sources.filter(({ text }) => /tasksPath\(/.test(text)).map(({ file }) => file)).toEqual(['useArenaWork.ts']);
    expect(sources.filter(({ text }) => /taskPath\(/.test(text)).map(({ file }) => file)).toEqual(['useTaskEvidence.ts']);
  });

  it('navigates only through the host hook and never with a raw location write', () => {
    expect(sources.filter(({ text }) => /window\.location|location\.(?:assign|href|replace)|\bwindow\.open\b/.test(text)).map(({ file }) => file)).toEqual([]);
    expect(sources.filter(({ text }) => /useHostNavigate/.test(text)).map(({ file }) => file)).toEqual(['HandoffRow.tsx', 'NeedsYouPanel.tsx']);
  });

  it('never passes the work-decision path or any write path to a request', () => {
    expect(sources.filter(({ text }) => /\bpost\b/i.test(text.replace(/\/\/.*$/gm, ''))).map(({ file }) => file).filter((file) => file !== 'copy.ts')).toEqual([]);
  });
});
