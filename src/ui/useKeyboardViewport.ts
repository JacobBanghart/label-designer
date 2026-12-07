import { useEffect } from "react";

import { PHONE_QUERY } from "./directUsbNotice.ts";

/**
 * Keep the app inside the part of a phone's screen the keyboard leaves.
 *
 * Tapping the price and typing a new one is the core phone task. With the
 * on-screen keyboard up, iOS Safari keeps the page its full height and scrolls
 * it to bring the field into view, which slides the label off the top of the
 * screen. Sizing the app to the visual viewport instead means the layout
 * shrinks above the keyboard: the canvas re-fits, and the label and the field
 * are both in view. (Android Chrome does the same itself, given
 * interactive-widget=resizes-content in index.html.)
 *
 * Phones only, and only at the page's natural zoom: a page pinch-zoomed in
 * also has a small visual viewport, and must not shrink the app to match.
 */
export function useKeyboardViewport() {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const root = document.documentElement;

    const sync = () => {
      const phone = window.matchMedia?.(PHONE_QUERY).matches === true;
      const height = visibleAppHeight(viewport, phone);
      if (height === null) {
        root.style.removeProperty("--app-height");
        return;
      }
      root.style.setProperty("--app-height", `${height}px`);
      // The page now fits what is visible; undo the scroll iOS made to reveal
      // the field, which would otherwise leave the toolbar above the screen.
      if (window.scrollY !== 0) window.scrollTo(0, 0);
      // And bring the field into view inside its own panel instead.
      const active = document.activeElement;
      if (active instanceof HTMLElement && active.closest(".sidebar")) {
        active.scrollIntoView({ block: "nearest" });
      }
    };

    sync();
    viewport.addEventListener("resize", sync);
    return () => {
      viewport.removeEventListener("resize", sync);
      root.style.removeProperty("--app-height");
    };
  }, []);
}

/**
 * The app's height in CSS px, or null to leave it at 100dvh: not a phone, or
 * the page is zoomed.
 */
export function visibleAppHeight(
  viewport: { height: number; scale: number },
  phone: boolean,
): number | null {
  if (!phone || Math.abs(viewport.scale - 1) > 0.01) return null;
  return Math.round(viewport.height);
}
