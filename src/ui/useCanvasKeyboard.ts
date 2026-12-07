/**
 * Keyboard access to the canvas itself.
 *
 * The Konva stage is a bitmap, so without this an element could be selected
 * only by pointing at it (or all at once with Ctrl+A). With the canvas focused,
 * Tab and Shift+Tab step the selection through the elements in paint order and
 * Enter opens the selected text for editing. Tab past either end lets focus
 * leave the canvas as usual, so the canvas never traps the keyboard.
 *
 * Arrow-key nudging, Delete and the rest stay with the window-level editor
 * shortcuts, which work whether or not the canvas has focus.
 */

import { useCallback, useEffect, useLayoutEffect, useRef, type KeyboardEvent } from "react";

import { isTextElement, type LabelDocument } from "../core/document.ts";
import type { EditorAction } from "../editor/store.ts";
import { cycleSelection } from "../editor/keyboardSelection.ts";

interface Options {
  doc: LabelDocument;
  selectedIds: readonly string[];
  dispatch: (action: EditorAction) => void;
  onEditStart: (id: string) => void;
}

export function useCanvasKeyboard({ doc, selectedIds, dispatch, onEditStart }: Options) {
  const ref = useRef<HTMLDivElement>(null);
  /*
   * The selection as of the last Tab, ahead of the render it causes. Key
   * repeat can deliver the next Tab before React has re-rendered, and stepping
   * from the rendered selection would then repeat a step.
   */
  const latest = useRef(selectedIds);
  useLayoutEffect(() => {
    latest.current = selectedIds;
  }, [selectedIds]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // Only keys aimed at the canvas itself; the inline text editor sits inside it.
    if (event.target !== event.currentTarget) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    if (event.key === "Tab") {
      // Stepping through elements is keyboard navigation: show the ring again.
      delete event.currentTarget.dataset.pointerFocus;
      const next = cycleSelection(
        doc.elements.map((el) => el.id),
        latest.current,
        event.shiftKey,
      );
      if (next === null) return; // run off the end: let focus move on
      event.preventDefault();
      latest.current = [next];
      dispatch({ type: "select", id: next });
      return;
    }
  };

  /*
   * The focus ring is for keyboard users. Chrome keeps :focus-visible on the
   * canvas once any key is pressed -- a shortcut, a nudge -- so every later
   * click on it still drew a heavy ring around the whole view. A pointer
   * press marks focus as the pointer's; Tab onto or within the canvas clears
   * the mark (see onKeyDown and the focus listener).
   */
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    // Whether the last key pressed anywhere was Tab: focus that arrives then
    // is keyboard navigation. Focus put back by code (after inline editing)
    // keeps whichever ring state the canvas had.
    let tabbed = false;
    const onPointerDown = () => {
      tabbed = false;
      node.dataset.pointerFocus = "";
    };
    const onKey = (event: globalThis.KeyboardEvent) => {
      tabbed = event.key === "Tab";
    };
    const onFocus = () => {
      if (tabbed) delete node.dataset.pointerFocus;
    };
    node.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKey, true);
    node.addEventListener("focus", onFocus);
    return () => {
      node.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKey, true);
      node.removeEventListener("focus", onFocus);
    };
  }, []);

  useEffect(() => {
    function onWindowKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key !== "Enter" && event.key !== "F2") return;
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      if (event.defaultPrevented || ownsEnter(event.target)) return;
      if (selectedIds.length !== 1) return;
      const element = doc.elements.find((el) => el.id === selectedIds[0]);
      if (!element || !isTextElement(element)) return;
      event.preventDefault();
      onEditStart(element.id);
    }
    window.addEventListener("keydown", onWindowKeyDown);
    return () => window.removeEventListener("keydown", onWindowKeyDown);
  }, [doc.elements, selectedIds, onEditStart]);

  /**
   * Put focus back on the canvas once inline editing ends from the keyboard,
   * rather than leaving it on the page body. A commit by clicking elsewhere has
   * already moved focus wherever the click went, and that is left alone.
   */
  const refocus = useCallback(() => {
    requestAnimationFrame(() => {
      const active = document.activeElement;
      if (!active || active === document.body) ref.current?.focus();
    });
  }, []);

  return { ref, onKeyDown, refocus };
}

/**
 * Whether the focused element has its own use for Enter: activating a button,
 * link, tab or menu item, or typing into a field. There Enter must keep doing
 * that -- after clicking the Text button, Enter should not both add a second
 * text element and open the first for editing.
 */
export function ownsEnter(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (/^(INPUT|TEXTAREA|SELECT|BUTTON|A|SUMMARY)$/.test(target.tagName)) return true;
  return /^(button|link|menuitem|tab|checkbox|radio|switch|option)$/.test(
    target.getAttribute("role") ?? "",
  );
}
