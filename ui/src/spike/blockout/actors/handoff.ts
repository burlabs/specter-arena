// SPECTER-SPIKE-ONLY: T09 focus handoff (FP-44). The canvas is never the keyboard path; it hands focus to the Arena's own rail, tray and List.
const TARGETS = [
  '.sa-arena-tray__button[aria-pressed="true"]',
  '.sa-arena-rail__row[aria-pressed="true"]',
  '.sa-arena-table__select[aria-current="true"]',
  '.sa-arena-tray__button',
  '.sa-arena-rail__row',
  '.sa-arena-table__select',
] as const;

/**
 * Moves focus to the selected entity's button in the rail, its collapsed tray or the List, else the first button of any. A collapsed
 * rail body or a closed List is hidden and cannot take focus, so each target is tried until one does. False when none does.
 */
export function handOffFocus(root: ParentNode = document): boolean {
  for (const selector of TARGETS) {
    const target = root.querySelector<HTMLElement>(selector);
    target?.focus();
    if (target !== null && target.ownerDocument.activeElement === target) return true;
  }
  return false;
}
