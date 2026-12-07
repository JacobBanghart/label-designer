/**
 * Konva rendering for text elements.
 *
 * Draws with core/textLayout.ts -- the same layout and the same draw routine
 * the rasterizer uses -- through a custom Shape, rather than Konva's own Text
 * node. Konva's Text wrapped, positioned and clipped lines its own way, and
 * the editor's text sat ~17px lower than the print on a 100px name and hid
 * lines the printer then burned over the elements below.
 */

import { useMemo } from "react";
import { Shape } from "react-konva";

import type { TextElement } from "../core/document.ts";
import { drawTextLayout, layoutText, type TextLayout } from "../core/textLayout.ts";
import { measureContext } from "./textMeasure.ts";
import { useFontFamily, useFontsVersion } from "./useFonts.ts";

/** The layout `element` prints with, or null where text cannot be measured. */
export function useTextLayout(element: TextElement): TextLayout | null {
  useFontFamily(element.fontFamily);
  // Re-measure when a face finishes loading: until then it measured the fallback.
  const fonts = useFontsVersion();
  return useMemo(() => {
    void fonts;
    const ctx = measureContext();
    return ctx ? layoutText(ctx, element) : null;
  }, [element, fonts]);
}

export function TextNode({ element }: { element: TextElement }) {
  const layout = useTextLayout(element);
  if (!layout) return null;
  return (
    <Shape
      width={element.widthPx}
      height={element.heightPx}
      listening={false}
      sceneFunc={(context) => {
        drawTextLayout(context._context, layout, element.widthPx, element.heightPx);
      }}
    />
  );
}
