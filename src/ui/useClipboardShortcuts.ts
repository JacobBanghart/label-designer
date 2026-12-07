/**
 * Copy, cut and paste of elements, plus Bring forward / Send back keys.
 *
 * Copy and paste listen for the browser's own clipboard events rather than
 * Ctrl+C / Ctrl+V keydowns. That is what lets a copy also land on the system
 * clipboard as JSON (so it pastes into another tab), and it leaves the existing
 * paste-a-file import alone: a paste carrying files is skipped here and handled
 * by the importer, exactly as before.
 *
 * Every handler defers to form fields, to text the user has selected on the
 * page, and to open dialogs and menus, where the browser's behaviour must win.
 */

import { useEffect } from "react";

import type { Element } from "../core/document.ts";
import type { EditorAction } from "../editor/store.ts";
import { getClipboard, parseClip, serializeClip, setClipboard } from "../editor/clipboard.ts";

interface Options {
  selectedElements: readonly Element[];
  dispatch: (action: EditorAction) => void;
}

function isOwnedByBrowser(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable) return true;
  return target.closest('[role="dialog"], [role="menu"]') !== null;
}

function hasTextSelection(): boolean {
  const selection = window.getSelection();
  return !!selection && !selection.isCollapsed && selection.toString() !== "";
}

export function useClipboardShortcuts({ selectedElements, dispatch }: Options) {
  useEffect(() => {
    function onCopyOrCut(event: ClipboardEvent) {
      if (isOwnedByBrowser(event.target) || hasTextSelection()) return;
      if (selectedElements.length === 0) return;
      setClipboard(selectedElements);
      // Best effort: the in-app copy above is what paste relies on.
      event.clipboardData?.setData("text/plain", serializeClip(selectedElements));
      event.preventDefault();
      if (event.type === "cut") {
        dispatch({ type: "remove", ids: selectedElements.map((el) => el.id) });
      }
    }

    function onPaste(event: ClipboardEvent) {
      if (isOwnedByBrowser(event.target)) return;
      // A pasted image or PDF is an import, handled elsewhere.
      if (event.clipboardData?.files.length) return;
      const text = event.clipboardData?.getData("text/plain") ?? "";
      // System clipboard first: if it holds elements, they are the most recent
      // copy, possibly from another tab. Otherwise fall back to the in-app one.
      const elements = (text && parseClip(text)) || getClipboard();
      if (!elements) return;
      event.preventDefault();
      dispatch({ type: "paste", elements });
    }

    function onKeyDown(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      if (isOwnedByBrowser(event.target) || selectedElements.length === 0) return;
      // Matched by key, with the physical key as a fallback for layouts where
      // the brackets need AltGr and so report something else.
      const forward = event.key === "]" || event.code === "BracketRight";
      const backward = event.key === "[" || event.code === "BracketLeft";
      if (!forward && !backward) return;
      event.preventDefault();
      dispatch({
        type: "reorderMany",
        ids: selectedElements.map((el) => el.id),
        direction: forward ? "forward" : "backward",
      });
    }

    window.addEventListener("copy", onCopyOrCut);
    window.addEventListener("cut", onCopyOrCut);
    window.addEventListener("paste", onPaste);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("copy", onCopyOrCut);
      window.removeEventListener("cut", onCopyOrCut);
      window.removeEventListener("paste", onPaste);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [selectedElements, dispatch]);
}
