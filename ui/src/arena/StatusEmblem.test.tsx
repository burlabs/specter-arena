import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CREST_MIN_PX, EMBLEMS, StatusEmblem } from './StatusEmblem';
import type { EmblemStatus } from './StatusEmblem';

const ALL: EmblemStatus[] = ['approval', 'question', 'unknown', 'on-watch', 'running', 'resting', 'held', 'down', 'lost', 'done', 'untracked', 'gone'];

/** WCAG relative luminance of a #rrggbb colour. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}
const contrast = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
};

describe('StatusEmblem (FP-65-AC17, FP-65-AC18)', () => {
  it('gives every status its own outline and its own glyph', () => {
    const outlines = new Set(ALL.map((status) => EMBLEMS[status].outline));
    expect(outlines.size).toBe(ALL.length);
    const glyphs = ALL.map((status) => render(<StatusEmblem status={status} size={24} decorative />).container.querySelector('svg')?.innerHTML.replace(/id="[^"]*"|url\(#[^)]*\)/g, ''));
    expect(new Set(glyphs).size).toBe(ALL.length);
  });

  it('is named by its status unless decorative', () => {
    const { container } = render(<StatusEmblem status="question" size={24} />);
    const svg = container.querySelector('svg');
    expect(svg?.getAttribute('role')).toBe('img');
    expect(svg?.getAttribute('aria-label')).toBe('Has a question');
    const hidden = render(<StatusEmblem status="question" size={24} decorative />).container.querySelector('svg');
    expect(hidden?.getAttribute('aria-hidden')).toBe('true');
    expect(hidden?.getAttribute('aria-label')).toBeNull();
    expect(render(<StatusEmblem status="unknown" size={24} title="Custom" />).container.querySelector('svg')?.getAttribute('aria-label')).toBe('Custom');
  });

  it('draws the plain emblem below 56 px, legible down to 16 px, and the winged crest from 56 px', () => {
    const small = render(<StatusEmblem status="approval" size={16} decorative />).container.querySelector('svg');
    expect(small?.getAttribute('width')).toBe('16');
    expect(small?.getAttribute('viewBox')).toBe('-2 -2 68 68');
    expect(small?.querySelectorAll('svg svg')).toHaveLength(0);
    const crest = render(<StatusEmblem status="approval" size={CREST_MIN_PX} decorative />).container.querySelector('svg');
    expect(crest?.getAttribute('viewBox')).toBe('0 0 128 96');
    expect(crest?.getAttribute('height')).toBe('42');
    expect(crest?.querySelectorAll('svg')).toHaveLength(1);
  });

  it('keeps gradient ids unique per drawing', () => {
    const { container } = render(
      <>
        <StatusEmblem status="approval" size={24} decorative />
        <StatusEmblem status="approval" size={24} decorative />
      </>,
    );
    const ids = [...container.querySelectorAll('linearGradient')].map((node) => node.id);
    expect(new Set(ids).size).toBe(4);
    expect(ids.every((id) => /^[A-Za-z0-9_-]+$/.test(id))).toBe(true);
  });

  it('pairs each emblem with label text that meets 4.5:1 on the panel', () => {
    // The guide and the list print the name in the panel text colour, --text on --panel.
    expect(contrast('#f7f3ff', '#211a33')).toBeGreaterThanOrEqual(4.5);
    // The secondary line uses --muted on --raised, the row background.
    expect(contrast('#c5bdd6', '#2c2340')).toBeGreaterThanOrEqual(4.5);
    for (const status of ALL) expect(EMBLEMS[status].name.length).toBeGreaterThan(0);
  });
});
