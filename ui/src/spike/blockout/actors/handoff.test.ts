import { afterEach, describe, expect, it } from 'vitest';
import { handOffFocus } from './handoff.ts';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('handOffFocus', () => {
  it('focuses the selected rail row first, then the current List button, then the first rail row, then the first List button', () => {
    document.body.innerHTML = `
      <button class="sa-arena-rail__row" id="r1" aria-pressed="false"></button>
      <button class="sa-arena-rail__row" id="r2" aria-pressed="true"></button>
      <button class="sa-arena-table__select" id="l1"></button>
      <button class="sa-arena-table__select" id="l2" aria-current="true"></button>`;
    expect(handOffFocus()).toBe(true);
    expect(document.activeElement?.id).toBe('r2');
    document.getElementById('r2')!.setAttribute('aria-pressed', 'false');
    handOffFocus();
    expect(document.activeElement?.id).toBe('l2');
    document.getElementById('l2')!.removeAttribute('aria-current');
    handOffFocus();
    expect(document.activeElement?.id).toBe('r1');
    document.querySelectorAll('.sa-arena-rail__row').forEach((node) => node.remove());
    handOffFocus();
    expect(document.activeElement?.id).toBe('l1');
  });

  it('prefers the selected tray button of a collapsed rail, and skips a target that cannot take focus', () => {
    document.body.innerHTML = `
      <div hidden><button class="sa-arena-rail__row" id="r1" aria-pressed="true"></button></div>
      <button class="sa-arena-tray__button" id="t1" aria-pressed="false"></button>
      <button class="sa-arena-tray__button" id="t2" aria-pressed="true"></button>
      <button class="sa-arena-table__select" id="l1"></button>`;
    handOffFocus();
    expect(document.activeElement?.id).toBe('t2');
    document.querySelectorAll('.sa-arena-tray__button').forEach((node) => node.remove());
    handOffFocus();
    expect(document.activeElement?.id).toBe('l1');
  });

  it('reports false when the Arena shows neither the rail nor the List', () => {
    expect(handOffFocus()).toBe(false);
  });
});
