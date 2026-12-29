// @vitest-environment node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { HERO_IDS } from '../contracts/types';
import { PENDING_MAX_MS } from './useSummoning';

const css = readFileSync(fileURLToPath(new URL('./arena.css', import.meta.url)), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

interface Found {
  selectors: string[];
  atRules: string[];
  keyframes: string[];
}

function walk(source: string, insideKeyframes = false): Found {
  const found: Found = { selectors: [], atRules: [], keyframes: [] };
  let index = 0;
  const readBlock = (): string => {
    let depth = 1;
    const start = index;
    while (depth > 0 && index < source.length) {
      const char = source[index++];
      if (char === '{') depth += 1;
      if (char === '}') depth -= 1;
    }
    return source.slice(start, index - 1);
  };
  while (index < source.length) {
    const open = source.indexOf('{', index);
    if (open === -1) break;
    const prelude = source.slice(index, open).trim();
    index = open + 1;
    const body = readBlock();
    if (prelude.startsWith('@')) {
      const name = prelude.split(/\s|\(/)[0] ?? prelude;
      found.atRules.push(name);
      if (name === '@keyframes') found.keyframes.push(prelude.split(/\s+/)[1] ?? '');
      const inner = walk(body, name === '@keyframes');
      found.selectors.push(...inner.selectors);
      found.atRules.push(...inner.atRules);
      found.keyframes.push(...inner.keyframes);
    } else if (!insideKeyframes) {
      found.selectors.push(...prelude.split(',').map((selector) => selector.trim()));
    }
  }
  return found;
}

describe('arena.css', () => {
  const { selectors, atRules, keyframes } = walk(css);

  it('has rules', () => {
    expect(selectors.length).toBeGreaterThan(60);
  });

  it('roots every selector at .specter-arena-root and uses no global selector', () => {
    expect(selectors.filter((selector) => !selector.startsWith('.specter-arena-root '))).toEqual([]);
    expect(css).not.toMatch(/@import|:root|(^|[\s,])(html|body)\b|tailwind/i);
  });

  it('prefixes every class below the root with sa-', () => {
    const classes = selectors.flatMap((selector) => [...selector.matchAll(/\.([A-Za-z0-9_-]+)/g)].map((match) => match[1] ?? ''));
    expect(classes.filter((name) => name !== 'specter-arena-root' && !name.startsWith('sa-'))).toEqual([]);
  });

  it('uses only @media and @keyframes with sa- names', () => {
    expect(new Set(atRules)).toEqual(new Set(['@media', '@keyframes']));
    expect(keyframes.length).toBeGreaterThan(0);
    expect(keyframes.filter((name) => !name.startsWith('sa-arena-'))).toEqual([]);
  });

  it('ends with the single reduced-motion block, the only place !important appears', () => {
    const marker = '@media (prefers-reduced-motion: reduce)';
    const at = css.lastIndexOf(marker);
    expect(at).toBeGreaterThan(-1);
    expect(css.slice(0, at)).not.toContain('!important');
    expect(css.slice(at).match(/@media/g)).toHaveLength(1);
    expect(css.slice(at)).toContain('animation: none !important');
    expect(css.slice(at)).toContain('transition: none !important');
  });

  it('defines an idle keyframe and an animation rule for each of the 12 heroes, and no keyframe without a rule', () => {
    expect(HERO_IDS).toHaveLength(12);
    for (const id of HERO_IDS) {
      expect(keyframes, id).toContain(`sa-arena-${id}-idle`);
      expect(selectors, id).toContain(`.specter-arena-root .sa-hero--${id}.sa-is-animated .sa-hero__img`);
      expect(css, id).toContain(`animation-name: sa-arena-${id}-idle;`);
    }
    expect(keyframes.filter((name) => name.endsWith('-idle'))).toHaveLength(12);
  });

  it('defines an attack and a cast keyframe and animation rule for each of the 12 heroes', () => {
    for (const id of HERO_IDS) {
      for (const move of ['attack', 'cast']) {
        expect(keyframes, `${id} ${move}`).toContain(`sa-arena-${id}-${move}`);
        expect(selectors, `${id} ${move}`).toContain(`.specter-arena-root .sa-hero--${id}.sa-is-${move}.sa-is-animated .sa-hero__img`);
      }
    }
    expect(keyframes).toEqual(expect.arrayContaining(['sa-arena-patchling-hit', 'sa-arena-patchbrute-hit']));
  });

  it('declares every keyframe a rule uses, and uses every keyframe it declares', () => {
    const used = new Set([...css.matchAll(/animation(?:-name)?:[^;]*;/g)].flatMap((declaration) => [...declaration[0].matchAll(/sa-arena-[a-z0-9-]+/g)].map((name) => name[0])));
    expect(keyframes.filter((name) => !used.has(name))).toEqual([]);
    expect([...used].filter((name) => !keyframes.includes(name ?? ''))).toEqual([]);
  });

  it('keeps every font size at 12px or more', () => {
    const sizes = [...css.matchAll(/font-size:\s*(\d+)px/g)].map((match) => Number(match[1]));
    expect(sizes.length).toBeGreaterThan(0);
    expect(sizes.filter((size) => size < 12)).toEqual([]);
  });

  it('carries no hex colour that a custom property already provides, and no hex at all', () => {
    const provided = ['#141020', '#211a33', '#2c2340', '#45375f', '#f7f3ff', '#c5bdd6', '#b49aff', '#ffd080', '#88dde6', '#92dfb8', '#ff9bae'];
    expect(provided.filter((hex) => css.toLowerCase().includes(hex))).toEqual([]);
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i);
  });

  it('defines the Ultimate layer, the hero gesture and the larger hit flash, all scoped and all before the reduced-motion block', () => {
    const wanted = ['.sa-ult-layer', '.sa-ult', '.sa-ult__mover', '.sa-ult__target', '.sa-ult__sheet', '.sa-ult__sheet--flight', '.sa-hero.sa-is-ultimate.sa-is-animated .sa-hero__img', '.sa-minion-impact.sa-minion-impact--ultimate i.sa-minion-impact__flash'];
    for (const selector of wanted) expect(selectors, selector).toContain(`.specter-arena-root ${selector}`);
    expect(keyframes).toEqual(expect.arrayContaining(['sa-arena-ult-frames', 'sa-arena-ult-window', 'sa-arena-ult-window-fade', 'sa-arena-ult-travel', 'sa-arena-ult-lean', 'sa-arena-ult-release']));
    const block = css.slice(css.indexOf('.specter-arena-root .sa-ult-layer'), css.lastIndexOf('@media (prefers-reduced-motion: reduce)'));
    expect(block).toContain('z-index: 5');
    expect(block).toContain('pointer-events: none');
    expect(block).not.toMatch(/!important|requestAnimationFrame|position:\s*fixed/);
  });

  it('starts a late hit part-way in through --sa-hit-late on the recoil, the flash and the chips', () => {
    const rule = css.match(/\.sa-minion--patchling\.sa-is-animated\.sa-is-hit,[^{]*\{[^}]*animation-delay: var\(--sa-hit-late, 0ms\);[^}]*\}/);
    expect(rule?.[0]).toContain('.sa-minion--patchbrute.sa-is-animated.sa-is-hit');
    expect(rule?.[0]).toContain('sa-minion-impact__flash');
    expect(rule?.[0]).toContain('sa-minion-impact__chip');
    expect(css.indexOf(rule?.[0] ?? '')).toBeGreaterThan(css.indexOf('animation: sa-arena-minion-spark 380ms'));
  });

  it('picks sheet frames with steps() and the flight loop, and carries no text in the layer', () => {
    expect(css).toMatch(/steps\(var\(--sa-ult-n\), jump-none\)/);
    expect(css).toMatch(/sa-arena-ult-frames var\(--sa-ult-frame-ms\)[^;]*var\(--sa-ult-loops\) both/);
    expect(css.slice(css.indexOf('.sa-ult-layer'), css.lastIndexOf('@media (prefers-reduced-motion: reduce)'))).not.toMatch(/content:|font-/);
  });

  it('steps the sheet canvas through its frames inside a one-frame window that clips the rest', () => {
    expect(selectors).toContain('.specter-arena-root .sa-ult__sheet > canvas');
    expect(css).toMatch(/\.sa-ult__sheet \{[^}]*overflow: hidden;[^}]*animation: sa-arena-ult-window /);
    expect(css).toMatch(/\.sa-ult__sheet > canvas \{[^}]*width: calc\(var\(--sa-ult-n\) \* 100%\);[^}]*animation: sa-arena-ult-frames /);
    expect(css).toMatch(/@keyframes sa-arena-ult-frames \{\s*from \{\s*translate: 0 0;\s*\}\s*to \{\s*translate: calc\(\(var\(--sa-ult-n\) - 1\) \/ var\(--sa-ult-n\) \* -100%\) 0;/);
    expect(css).not.toContain('--sa-ult-url');
  });

  it('stacks the Ultimate layer above the strike layer and a playing Ultimate hero above its neighbours', () => {
    expect(css).toMatch(/\.sa-strike-layer \{[^}]*z-index: 4/);
    expect(css).toMatch(/\.sa-ult-layer \{[^}]*z-index: 5/);
    expect(css).toMatch(/\.sa-token--specter:has\(\.sa-hero\.sa-is-ultimate\) \{[^}]*z-index: 4/);
  });

  it('defines the summoning effect: scoped, pointer-events-free, stepped, keyed by the filter, and behind the Ultimate layer', () => {
    for (const selector of ['.sa-summon-defs', '.sa-hero__summon', '.sa-arena-stage.sa-is-summon-pending .sa-token--specter', '.sa-hero.sa-is-summoning.sa-is-animated .sa-hero__img', '.sa-token.sa-is-summoning .sa-token__label']) expect(selectors, selector).toContain(`.specter-arena-root ${selector}`);
    expect(keyframes).toEqual(expect.arrayContaining(['sa-arena-summon-frames', 'sa-arena-summon-window', 'sa-arena-summon-reveal']));
    const rule = css.slice(css.indexOf('.specter-arena-root .sa-hero__summon {'), css.indexOf('}', css.indexOf('.specter-arena-root .sa-hero__summon {')));
    expect(rule).toContain('pointer-events: none');
    expect(rule).toContain('z-index: 4');
    expect(rule).toContain('filter: url(#sa-summon-key)');
    expect(rule).toContain('background-size: 1600% 100%');
    expect(rule).toMatch(/steps\(16, jump-none\)/);
    expect(rule).toContain('opacity: 0');
  });

  it('holds the Specters back for the entrance only on the CSS clock, so they show again with no script and no re-render', () => {
    const start = css.indexOf('.specter-arena-root .sa-arena-stage.sa-is-summon-pending .sa-token--specter {');
    const rule = css.slice(start, css.indexOf('}', start));
    expect(rule).toContain(`animation: sa-arena-summon-hold ${PENDING_MAX_MS}ms linear 1;`);
    expect(rule).not.toMatch(/(^|[\s;{])opacity:/);
    const keyframes = css.slice(css.indexOf('@keyframes sa-arena-summon-hold'), css.indexOf('@keyframes sa-arena-summon-reveal'));
    expect(keyframes.replace(/\s+/g, ' ')).toContain('from, to { opacity: 0; }');
  });

  it('animates Vi only on the img: cast and attack keyframes are identity at 0% and 100%, and no Vi rule animates .sa-hero or the token', () => {
    for (const move of ['attack', 'cast']) {
      const start = css.indexOf(`@keyframes sa-arena-vi-${move}`);
      const body = css.slice(start, css.indexOf('@keyframes', start + 1));
      expect(body.replace(/\s+/g, ' '), move).toMatch(/\{ ?0%, 100% \{ transform: translate3d\(0, 0, 0\) rotate\(0deg\) scale\(1\); \}/);
    }
    const animating = [...css.matchAll(/([^{}]+)\{[^{}]*animation(?:-name)?:[^;]*sa-arena-vi-[^;]*;/g)].map((match) => match[1]!.trim());
    expect(animating.length).toBeGreaterThan(0);
    for (const selector of animating) expect(selector, selector).toMatch(/\.sa-hero__img$|\.sa-fx-vi-|^\.specter-arena-root \.sa-hero--vi/);
    expect(animating.filter((selector) => /\.sa-hero--vi(\.[a-z-]+)*$|\.sa-token/.test(selector))).toEqual([]);
    expect(css).toContain('.specter-arena-root .sa-hero--vi.sa-is-cast.sa-is-animated .sa-hero__img');
  });

  it('gives only Vi a still ground shadow: the img drop-shadow is off, the ::after is centred on the foot point, never animated while casting, and revealed with the sprite', () => {
    expect(css).toMatch(/\.sa-hero--vi \.sa-hero__img \{\s*filter: none;\s*\}/);
    const rule = css.match(/\.sa-hero--vi::after \{[^}]*\}/)?.[0] ?? '';
    for (const part of ['z-index: -1', 'left: 49.9%', 'top: 90.8%', 'transform: translate(-50%, -50%)', 'pointer-events: none']) expect(rule, part).toContain(part);
    expect(rule).not.toMatch(/animation/);
    expect(selectors.filter((selector) => selector.includes('::after') && selector.includes('.sa-hero--'))).toEqual(['.specter-arena-root .sa-hero--vi::after', '.specter-arena-root .sa-hero--vi.sa-is-summoning.sa-is-animated::after']);
    expect(css).toMatch(/\.sa-hero--vi\.sa-is-summoning\.sa-is-animated::after \{\s*animation: sa-arena-summon-reveal /);
  });

  it('scopes the Vi effect layers and keeps every Vi animation under an animated or effect selector', () => {
    const fx = selectors.filter((selector) => selector.includes('sa-fx-vi-'));
    expect(fx.length).toBeGreaterThan(10);
    expect(keyframes).toEqual(expect.arrayContaining(['sa-arena-vi-quill-trail', 'sa-arena-vi-quill-fly', 'sa-arena-vi-quill-burst', 'sa-arena-vi-quill-fleck', 'sa-arena-vi-updraft', 'sa-arena-vi-wake', 'sa-arena-vi-feather-rise']));
  });
});

describe('minion direction', () => {
  it('never mirrors a minion: it faces right, as the Specters do', () => {
    expect(css).not.toMatch(/\.sa-minion[^{]*\{[^}]*scaleX\(-1\)/);
  });
});
