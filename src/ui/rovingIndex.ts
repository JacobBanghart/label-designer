/**
 * Arrow-key navigation through a list of items: menu items, tabs, and the like.
 *
 * One pure function rather than a copy per widget, because the WAI-ARIA menu
 * and tabs patterns agree on everything except which arrows apply: a vertical
 * menu uses Up/Down, a horizontal tab strip uses Left/Right. Both wrap at the
 * ends and both treat Home/End as first/last.
 */

export type RovingOrientation = "vertical" | "horizontal";

/**
 * The index to move to for `key`, or null when the key is not a navigation key
 * (so the caller leaves it alone).
 *
 * `current` may be -1, meaning nothing is focused yet: "next" then lands on the
 * first item and "previous" on the last, as a freshly opened menu should.
 */
export function rovingIndex(
  current: number,
  key: string,
  count: number,
  orientation: RovingOrientation,
): number | null {
  if (count <= 0) return null;
  const next = orientation === "vertical" ? "ArrowDown" : "ArrowRight";
  const previous = orientation === "vertical" ? "ArrowUp" : "ArrowLeft";

  switch (key) {
    case next:
      return current < 0 ? 0 : (current + 1) % count;
    case previous:
      return current < 0 ? count - 1 : (current - 1 + count) % count;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return null;
  }
}

/**
 * `ids` with `id` moved `delta` places (clamped to the list), or null when it
 * cannot move. For keyboard reordering, the alternative to drag and drop.
 */
export function moveItem(ids: readonly string[], id: string, delta: number): string[] | null {
  const from = ids.indexOf(id);
  if (from === -1) return null;
  const to = Math.max(0, Math.min(ids.length - 1, from + delta));
  if (to === from) return null;
  const next = [...ids];
  next.splice(to, 0, next.splice(from, 1)[0]!);
  return next;
}
