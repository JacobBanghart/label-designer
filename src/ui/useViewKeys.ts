/**
 * Ctrl/Cmd + "+" / "-" / "0": zoom the canvas in, out, and to fit.
 *
 * The browser's own page zoom on those keys scaled the whole interface and
 * left the label's zoom where it was, which is never what was meant in a
 * design tool. Claimed everywhere, text fields included: none of them has a
 * use for these keys.
 *
 * Also stops Ctrl+wheel (and a trackpad pinch) from zooming the page when it
 * lands on the canvas's overlays -- the zoom controls, the notices -- rather
 * than on the canvas, which handles it itself.
 */

import { useEffect, useRef, type RefObject } from "react";

export type ViewKey = "in" | "out" | "fit";

/** Which view command a keydown is, if any. */
export function viewKey(event: {
  key: string;
  code?: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}): ViewKey | null {
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return null;
  // "=" is "+" without Shift on US layouts; the numpad has its own codes.
  if (event.key === "+" || event.key === "=" || event.code === "NumpadAdd") return "in";
  if (event.key === "-" || event.key === "_" || event.code === "NumpadSubtract") return "out";
  if (event.key === "0" || event.code === "Numpad0") return "fit";
  return null;
}

export function useViewKeys(area: RefObject<HTMLElement | null>, run: (key: ViewKey) => void) {
  const runRef = useRef(run);
  runRef.current = run;

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const key = viewKey(event);
      if (!key) return;
      event.preventDefault();
      runRef.current(key);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const element = area.current;
    if (!element) return;
    function onWheel(event: WheelEvent) {
      if (event.ctrlKey || event.metaKey) event.preventDefault();
    }
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [area]);
}
