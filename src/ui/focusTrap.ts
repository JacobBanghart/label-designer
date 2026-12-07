/**
 * Keeping Tab inside a modal dialog.
 *
 * Pure so it can be tested without a DOM: given the dialog's focusable items in
 * tab order and the one that has focus, say where Tab must go instead -- or
 * null when the browser's own move stays inside the dialog and should proceed.
 */
export function trapTarget<T>(items: readonly T[], active: T | null, backwards: boolean): T | null {
  if (items.length === 0) return null;
  const first = items[0]!;
  const last = items[items.length - 1]!;
  const index = active === null ? -1 : items.indexOf(active);

  // Focus is on the dialog itself, or somehow outside it: enter at an end.
  if (index === -1) return backwards ? last : first;
  if (backwards && index === 0) return last;
  if (!backwards && index === items.length - 1) return first;
  return null;
}

/** What counts as focusable inside a dialog. */
export const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type=hidden])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");
