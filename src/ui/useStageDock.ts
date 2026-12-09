/**
 * Room around the label for everything that is not the label.
 *
 * At desktop and tablet widths the status pills, the off-label warning, the
 * barcode warning and the undo notice used to float over the canvas, where
 * they covered the label's bottom edge and the resize handles on it; and the
 * size caption sat where the rotate handle of a top-edge element lands. Now:
 *
 *  - the stage area keeps a band at the top for the caption and a dock at the
 *    bottom for the zoom controls and the notices, as padding, which the
 *    canvas -- sized to the content box -- never extends into;
 *  - the dock grows if the notices it holds need more than its one row, and
 *    the fit shrinks with it, so a notice never lands on the label;
 *  - Fit leaves room above the label for the rotate handle.
 *
 * Phone widths (720px and under) have their own docking, in app.css, and keep
 * the fit margin they had.
 */

import { useEffect, useState, type RefObject } from "react";

import type { FitMargin } from "./zoom.ts";
import { useCoarsePointer } from "./useCoarsePointer.ts";

/** Wider than the phone layout's breakpoint (see app.css). */
const WIDE_QUERY = "(min-width: 721px)";

/** The phone layout's margin, unchanged. */
const NARROW_MARGIN = 48;

/**
 * Fit margins, total per axis. Vertically, room either side for the rotate
 * handle of an element touching the label's top edge: 28px out plus half its
 * 12px knob with a mouse, and the larger, padded handle on touch (see the
 * Transformer in LabelCanvas).
 */
export function fitMargin(wide: boolean, coarse: boolean): FitMargin {
  if (!wide) return NARROW_MARGIN;
  return { x: 48, y: coarse ? 2 * 68 : 2 * 40 };
}

function useWide(): boolean {
  const [wide, setWide] = useState(
    () => typeof window !== "undefined" && window.matchMedia?.(WIDE_QUERY).matches !== false,
  );
  useEffect(() => {
    const media = window.matchMedia?.(WIDE_QUERY);
    if (!media) return;
    const sync = () => setWide(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  return wide;
}

/**
 * Keep the stage area's dock sized to what is in it, through two CSS custom
 * properties the wide layout's padding reads: --dock-notices (the height of
 * the label warnings docked there; transient notices float top-right instead) and --dock-zoom (the zoom controls' width, which the notices keep
 * clear of). Returns the fit margin for the current layout.
 */
export function useStageDock(area: RefObject<HTMLElement | null>): { fitMargin: FitMargin } {
  const wide = useWide();
  const coarse = useCoarsePointer();

  useEffect(() => {
    const element = area.current;
    const notices = element?.querySelector<HTMLElement>(".stage-messages");
    const zoom = element?.querySelector<HTMLElement>(".zoom-controls");
    if (!element || !notices || !zoom) return;

    const sync = () => {
      element.style.setProperty("--dock-notices", `${Math.ceil(notices.offsetHeight)}px`);
      element.style.setProperty("--dock-zoom", `${Math.ceil(zoom.offsetWidth)}px`);
    };
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(notices);
    observer.observe(zoom);
    return () => observer.disconnect();
  }, [area]);

  return { fitMargin: fitMargin(wide, coarse) };
}
