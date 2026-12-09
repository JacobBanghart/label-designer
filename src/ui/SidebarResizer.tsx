/**
 * The draggable divider between the canvas and the desktop sidebar.
 *
 * Drag it, or focus it and use the arrow keys (Shift for bigger steps, Home
 * and End for the limits, Enter for the default). Double-click resets it.
 * The phone layout has no divider: the sidebar is a bottom sheet there.
 *
 * WCAG 2.5.7 (Dragging Movements) asks for a single-pointer alternative to a
 * drag. There deliberately is none beyond the double-click reset: the width
 * is a convenience, not a function -- every control works at the default
 * width -- and the keyboard covers fine adjustment. Reviewed in the December
 * 2026 accessibility audit and left as is.
 */

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";

import {
  DEFAULT_SIDEBAR_WIDTH,
  MIN_SIDEBAR_WIDTH,
  SIDEBAR_WIDTH_KEY,
  clampSidebarWidth,
  keyedSidebarWidth,
  maxSidebarWidth,
  readSidebarWidth,
} from "./sidebarWidth.ts";
import { useT } from "../i18n/react.ts";

const viewportWidth = () => (typeof window === "undefined" ? 1280 : window.innerWidth);

export interface SidebarWidth {
  /** The width shown: the stored choice clamped to this window. */
  width: number;
  max: number;
  dragging: boolean;
  setWidth: (width: number) => void;
  setDragging: (dragging: boolean) => void;
  /** The sidebar's style: its width as a custom property the CSS reads. */
  style: CSSProperties;
}

export function useSidebarWidth(): SidebarWidth {
  const [stored, setStored] = useState(readSidebarWidth);
  const [viewport, setViewport] = useState(viewportWidth);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const sync = () => setViewport(viewportWidth());
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, []);

  // Saved when a drag ends, not on every pointer move.
  useEffect(() => {
    if (dragging) return;
    try {
      localStorage.setItem(SIDEBAR_WIDTH_KEY, String(stored));
    } catch {
      // A lost preference is not worth surfacing.
    }
  }, [stored, dragging]);

  const width = clampSidebarWidth(stored, viewport);
  const setWidth = useCallback(
    (next: number) => setStored(clampSidebarWidth(next, viewportWidth())),
    [],
  );
  return {
    width,
    max: maxSidebarWidth(viewport),
    dragging,
    setWidth,
    setDragging,
    style: { "--sidebar-width": `${width}px` } as CSSProperties,
  };
}

export function SidebarResizer({ sidebar }: { sidebar: SidebarWidth }) {
  const t = useT();
  const start = useRef<{ x: number; width: number } | null>(null);
  const { width, max, dragging, setWidth, setDragging } = sidebar;

  useEffect(() => {
    if (!dragging) return;
    document.documentElement.classList.add("resizing-sidebar");
    return () => document.documentElement.classList.remove("resizing-sidebar");
  }, [dragging]);

  return (
    <div
      className={dragging ? "sidebar-resizer dragging" : "sidebar-resizer"}
      role="separator"
      aria-orientation="vertical"
      aria-label={t("app.resizer.label")}
      aria-controls="sidebar"
      aria-valuenow={width}
      aria-valuemin={MIN_SIDEBAR_WIDTH}
      aria-valuemax={max}
      title={t("app.resizer.title")}
      tabIndex={0}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        start.current = { x: event.clientX, width };
        setDragging(true);
      }}
      onPointerMove={(event) => {
        if (!start.current) return;
        // The sidebar is on the right: moving the divider left widens it.
        setWidth(start.current.width + start.current.x - event.clientX);
      }}
      onPointerUp={(event) => {
        if (!start.current) return;
        event.currentTarget.releasePointerCapture(event.pointerId);
        start.current = null;
        setDragging(false);
      }}
      onPointerCancel={() => {
        start.current = null;
        setDragging(false);
      }}
      onDoubleClick={() => setWidth(DEFAULT_SIDEBAR_WIDTH)}
      onKeyDown={(event) => {
        const next = keyedSidebarWidth(event.key, event.shiftKey, width, window.innerWidth);
        if (next === null) return;
        event.preventDefault();
        setWidth(next);
      }}
    />
  );
}
