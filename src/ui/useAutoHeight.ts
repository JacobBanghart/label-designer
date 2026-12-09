/**
 * Keeps every auto-height text box exactly as tall as its wrapped text.
 *
 * Measuring needs the browser's fonts, which the pure editor reducer does not
 * have, so the box settles here, after any change to the document and again
 * when a font face finishes loading. The settle amends the present undo step
 * (see the `settleTextHeights` action), so it never becomes an edit of its own.
 */

import { useLayoutEffect } from "react";

import { isTextElement, type LabelDocument } from "../core/document.ts";
import { fittedTextHeight } from "../core/textLayout.ts";
import type { EditorAction } from "../editor/store.ts";
import { measureContext } from "./textMeasure.ts";
import { useFontsVersion } from "./useFonts.ts";

export function useAutoHeight(doc: LabelDocument, dispatch: (action: EditorAction) => void): void {
  const fonts = useFontsVersion();
  // Before paint, so a box never shows a frame at its old height.
  useLayoutEffect(() => {
    void fonts;
    const ctx = measureContext();
    if (!ctx) return;
    const heights: { id: string; heightPx: number }[] = [];
    for (const el of doc.elements) {
      if (!isTextElement(el) || !el.autoHeight || el.shrinkToFit) continue;
      const heightPx = fittedTextHeight(ctx, el);
      if (heightPx !== el.heightPx) heights.push({ id: el.id, heightPx });
    }
    if (heights.length > 0) dispatch({ type: "settleTextHeights", heights });
  }, [doc, fonts, dispatch]);
}
