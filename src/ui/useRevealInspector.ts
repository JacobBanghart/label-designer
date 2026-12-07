import { useEffect, useRef, type RefObject } from "react";

/**
 * Scroll the sidebar back to the inspector when the selection changes.
 *
 * The inspector sits at the top of the sidebar, above the label library. On a
 * phone the sidebar is a short panel under the canvas, and having scrolled down
 * to the library once, tapping an element would change an inspector that is
 * out of sight -- the "change the price" field is right there, just not
 * visible.
 */
export function useRevealInspector(
  sidebar: RefObject<HTMLElement | null>,
  selectedIds: readonly string[],
) {
  const previous = useRef<readonly string[]>(selectedIds);

  useEffect(() => {
    const before = previous.current;
    previous.current = selectedIds;
    if (!shouldReveal(before, selectedIds)) return;
    const element = sidebar.current;
    if (element && element.scrollTop > 0) element.scrollTo({ top: 0 });
  }, [sidebar, selectedIds]);
}

/** A selection that gained an element brings its inspector into view. */
export function shouldReveal(before: readonly string[], after: readonly string[]): boolean {
  return after.some((id) => !before.includes(id));
}
