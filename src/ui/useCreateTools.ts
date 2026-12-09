/**
 * Adding elements from the keyboard and the toolbar, without a drag.
 *
 * - T and the Text button add text and open it for typing straight away, the
 *   placeholder selected, so the next keys replace it. Before, the new text
 *   sat unedited and typing "l" switched to the Line tool.
 * - With a shape tool active, Enter places a default-size shape in free space
 *   and returns to the select tool, as drawing one does (WCAG 2.5.7: dragging
 *   must not be the only way). The pen is exempt: its stroke is the drag.
 */

import { useCallback, useEffect } from "react";

import type { LabelDocument } from "../core/document.ts";
import { createTextElement } from "../editor/operations.ts";
import { placeNew } from "../editor/placement.ts";
import type { EditorAction } from "../editor/store.ts";
import { t } from "../i18n/index.ts";
import type { Tool } from "./LabelCanvas.tsx";
import { ownsEnter } from "./useCanvasKeyboard.ts";

interface Options {
  doc: LabelDocument;
  dispatch: (action: EditorAction) => void;
  tool: Tool;
  setTool: (tool: Tool) => void;
  startEditing: (id: string) => void;
}

export function useCreateTools({ doc, dispatch, tool, setTool, startEditing }: Options) {
  const addText = useCallback(() => {
    const element = placeNew(doc, createTextElement(doc, t("canvas.newText")));
    dispatch({ type: "addElement", element });
    startEditing(element.id);
  }, [doc, dispatch, startEditing]);

  useEffect(() => {
    if (!tool || tool === "freehand") return;
    const kind = tool;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Enter") return;
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      if (event.defaultPrevented || ownsEnter(event.target)) return;
      // Ahead of Enter's other meaning, editing the selected text.
      event.preventDefault();
      event.stopImmediatePropagation();
      dispatch({ type: "addShape", kind });
      setTool(null);
    }
    window.addEventListener("keydown", onKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", onKeyDown, { capture: true });
  }, [tool, dispatch, setTool]);

  return { addText };
}
