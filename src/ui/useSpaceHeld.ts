/**
 * Space + drag pans the canvas, the convention of every drawing tool.
 *
 * Space is also how a keyboard presses a focused button, and how a text field
 * gets a space typed into it, so it is only claimed when it cannot mean
 * either: focus is on the page or the canvas itself, or the pointer is over
 * the canvas while focus sits on some non-text control (the toolbar button
 * just clicked to pick a tool, say). A text field always keeps its spaces.
 */

import { useEffect, useRef, useState } from "react";

export function claimsSpace(target: {
  tagName: string;
  isContentEditable: boolean;
  /** Focus is inside the stage area (the canvas or its overlays). */
  insideStage: boolean;
  pointerOverStage: boolean;
}): boolean {
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable) return false;
  if (target.tagName === "BODY" || target.insideStage) return true;
  return target.pointerOverStage;
}

/**
 * Whether Space is being held for panning. `stage` is the element the pointer
 * must be over (the canvas); `area` is the region whose focus counts as the
 * canvas's own.
 */
export function useSpaceHeld(
  stage: () => HTMLElement | null,
  area: () => HTMLElement | null,
): boolean {
  const [held, setHeld] = useState(false);
  const pointerOver = useRef(false);
  const areaRef = useRef(area);
  areaRef.current = area;
  const stageRef = useRef(stage);
  stageRef.current = stage;

  // Looked up once mounted: the canvas element exists by then.
  useEffect(() => {
    const element = stageRef.current();
    if (!element) return;
    const enter = () => (pointerOver.current = true);
    const leave = () => (pointerOver.current = false);
    element.addEventListener("pointerenter", enter);
    element.addEventListener("pointerleave", leave);
    return () => {
      element.removeEventListener("pointerenter", enter);
      element.removeEventListener("pointerleave", leave);
    };
  }, []);

  useEffect(() => {
    let claimed = false;
    function onKeyDown(event: KeyboardEvent) {
      if (event.code !== "Space" || event.ctrlKey || event.metaKey || event.altKey) return;
      if (claimed) {
        // Auto-repeat: still ours, and still must not scroll or press anything.
        event.preventDefault();
        return;
      }
      const target = (event.target as HTMLElement | null) ?? document.body;
      const claim = claimsSpace({
        tagName: target.tagName,
        isContentEditable: target.isContentEditable,
        insideStage: Boolean(areaRef.current()?.contains(target)),
        pointerOverStage: pointerOver.current,
      });
      if (!claim) return;
      event.preventDefault();
      claimed = true;
      setHeld(true);
    }
    function onKeyUp(event: KeyboardEvent) {
      if (event.code !== "Space" || !claimed) return;
      // A button's Space activation fires on keyup; this press was a pan.
      event.preventDefault();
      claimed = false;
      setHeld(false);
    }
    function release() {
      claimed = false;
      setHeld(false);
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", release);
    };
  }, []);

  return held;
}
