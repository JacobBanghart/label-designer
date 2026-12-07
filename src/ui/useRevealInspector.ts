import { useEffect, useRef, type RefObject } from "react";

/**
 * Bring the inspector into view in the sidebar when the selection changes.
 *
 * On a phone the sidebar is a short panel under the canvas. Having scrolled it
 * once, tapping an element would change an inspector that is out of sight --
 * and with the Layers list above the inspector, even an unscrolled panel left
 * the "change the price" field below the screen's edge. The panel scrolls just
 * enough to show the top of the inspector, its first field included, under the
 * tabs; a tall desktop sidebar, where it already shows, does not move.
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
    const panel = sidebar.current;
    const inspector = panel?.querySelector<HTMLElement>(".inspector");
    if (!panel || !inspector) return;
    const box = panel.getBoundingClientRect();
    const tabs = panel.querySelector<HTMLElement>(".sidebar-tabs");
    // Sticky on phones: the panel's visible part starts under the tabs (and
    // the bottom sheet's grab handle above them).
    const sticky =
      tabs && getComputedStyle(tabs).position === "sticky"
        ? Math.max(0, tabs.getBoundingClientRect().bottom - box.top)
        : 0;
    const top = revealScrollTop({
      scrollTop: panel.scrollTop,
      panelTop: box.top,
      panelHeight: panel.clientHeight,
      stickyHeight: sticky,
      // A little air between the tabs and the inspector's heading.
      targetTop: inspector.getBoundingClientRect().top - 8,
    });
    if (top !== null) panel.scrollTo({ top });
  }, [sidebar, selectedIds]);
}

/** A selection that gained an element brings its inspector into view. */
export function shouldReveal(before: readonly string[], after: readonly string[]): boolean {
  return after.some((id) => !before.includes(id));
}

/**
 * How much of the inspector must show: its heading and the first field (the
 * text's Content, a barcode's data) -- what a tap on an element is usually for.
 */
export const REVEAL_PX = 160;

/**
 * Where to scroll the panel so the inspector's top REVEAL_PX are visible, or
 * null when they already are. All positions are viewport pixels.
 */
export function revealScrollTop(view: {
  scrollTop: number;
  panelTop: number;
  panelHeight: number;
  stickyHeight: number;
  targetTop: number;
}): number | null {
  const visibleTop = view.panelTop + view.stickyHeight;
  const visibleBottom = view.panelTop + view.panelHeight;
  const room = Math.min(REVEAL_PX, visibleBottom - visibleTop);
  if (view.targetTop >= visibleTop && view.targetTop + room <= visibleBottom) return null;
  return Math.max(0, view.scrollTop + view.targetTop - visibleTop);
}
