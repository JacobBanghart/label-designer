/**
 * The toolbar's drawing tools: a plain group on a desktop, a sideways-scrolling
 * row with visible edges on a phone.
 *
 * On a phone the row sits under the toolbar's first line (name, Undo, Redo,
 * Print, More). It is rendered there through a portal into a slot that comes
 * after those controls in the DOM, so Tab walks the toolbar in the order it is
 * drawn: CSS reordering alone left the tools before Print in tab order while
 * they were drawn after it.
 *
 * The row scrolls, and nothing said so: the tools past the edge were simply
 * cut off. An edge with more tools beyond it now has a chevron, which scrolls
 * the row along when tapped, and the row stops at the last tool that fits
 * whole before it (edgeCuts): a tool is never seen cut in half under it.
 */

import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { useT } from "../i18n/react.ts";
import { chevronScrollLeft, edgeCuts, overflowEdges } from "./toolRowScroll.ts";
import { NARROW_QUERY, useMediaQuery } from "./useMediaQuery.ts";

interface Props {
  /** Where the row goes on a phone; until it exists, the row stays in place. */
  slot: HTMLElement | null;
  children: ReactNode;
}

export function ToolRow({ slot, children }: Props) {
  const narrow = useMediaQuery(NARROW_QUERY);
  if (!narrow || !slot) return <div className="group tools">{children}</div>;
  return createPortal(<ScrollingToolRow>{children}</ScrollingToolRow>, slot);
}

function ScrollingToolRow({ children }: { children: ReactNode }) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: false, end: false });

  const measure = useCallback(() => {
    const row = ref.current;
    if (!row) return;
    const next = overflowEdges(row);
    setEdges((prev) => (prev.start === next.start && prev.end === next.end ? prev : next));
    // Where the row stops short of each chevron, so no tool shows cut in half.
    const cuts = edgeCuts(chipExtents(row), row.clientWidth, next);
    row.style.setProperty("--cut-start", `${cuts.start}px`);
    row.style.setProperty("--cut-end", `${cuts.end}px`);
  }, []);

  // Before paint, so the chevron is there on the first frame, and again
  // whenever the row or a tool in it changes width.
  useLayoutEffect(() => {
    measure();
    const row = ref.current;
    if (!row || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    for (const child of Array.from(row.children)) observer.observe(child);
    return () => observer.disconnect();
  }, [measure]);

  const scroll = (direction: 1 | -1) => {
    const row = ref.current;
    if (!row) return;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    row.scrollTo({
      left: chevronScrollLeft(chipExtents(row), row, direction),
      behavior: still ? "auto" : "smooth",
    });
  };

  /*
   * The chevrons are for fingers and mice. They are left out of the tab order
   * and the accessibility tree: every tool in the row is itself focusable and
   * scrolls into view when focused, and a focused chevron would lose focus the
   * moment it scrolled the row to the end and disappeared.
   */
  return (
    <div className="tool-row">
      <div ref={ref} className="group tools" onScroll={measure}>
        {children}
      </div>
      {edges.start && (
        <button
          type="button"
          className="tool-row-more start"
          tabIndex={-1}
          aria-hidden="true"
          title={t("app.tools.earlier")}
          onClick={() => scroll(-1)}
        >
          <span>‹</span>
        </button>
      )}
      {edges.end && (
        <button
          type="button"
          className="tool-row-more end"
          tabIndex={-1}
          aria-hidden="true"
          title={t("app.tools.more")}
          onClick={() => scroll(1)}
        >
          <span>›</span>
        </button>
      )}
    </div>
  );
}

/** Each tool's horizontal extent, relative to the row's visible left edge. */
function chipExtents(row: HTMLElement): { left: number; right: number }[] {
  const box = row.getBoundingClientRect();
  return Array.from(row.children)
    .map((child) => child.getBoundingClientRect())
    .filter((rect) => rect.width > 0)
    .map((rect) => ({ left: rect.left - box.left, right: rect.right - box.left }));
}
