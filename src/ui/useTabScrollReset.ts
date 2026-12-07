import { useLayoutEffect, useRef, type RefObject } from "react";

/**
 * Every sidebar tab opens at its top.
 *
 * The four tabs share one scrolling panel, so a tab opened after scrolling
 * another one inherited its scroll position: the Printer tab, say, opened
 * halfway down with its heading and first settings out of sight.
 *
 * A layout effect, so the reset lands before paint and before the panels' own
 * effects run: one that scrolls something of its own into view (the Labels
 * tab revealing the open label) still gets the last word.
 */
export function useTabScrollReset(panel: RefObject<HTMLElement | null>, tab: string) {
  const previous = useRef(tab);
  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = tab;
    if (panel.current) resetScroll(panel.current, before, tab);
  }, [panel, tab]);
}

/** Back to the top when the tab changed. Returns whether it reset. */
export function resetScroll(panel: { scrollTop: number }, before: string, after: string): boolean {
  if (before === after || panel.scrollTop === 0) return false;
  panel.scrollTop = 0;
  return true;
}
