// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('./blockout.css', import.meta.url), 'utf8');

describe('blockout.css', () => {
  it('scopes every rule under the blockout root and uses no global selector', () => {
    const selectors = css
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/@media[^{]*\{/g, '')
      .split('}')
      .map((rule) => rule.split('{')[0]!.trim())
      .filter((selector) => selector !== '')
      .flatMap((group) => group.split(',').map((selector) => selector.trim()));
    expect(selectors.length).toBeGreaterThan(10);
    for (const selector of selectors) expect(selector).toMatch(/^\.specter-arena-blockout-root( |$)/);
    expect(css).not.toMatch(/(^|[\s,}])(:root|html|body|\*)\s*[{,]/);
  });
});
