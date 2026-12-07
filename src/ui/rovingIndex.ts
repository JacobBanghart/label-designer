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
