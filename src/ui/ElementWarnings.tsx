/**
 * On-canvas flags for elements that will not print the way they look:
 *
 *   - text that does not fit its box (the cut-off part prints cut off too);
 *   - an image whose 1-bit result loses most of what the canvas shows;
 *   - with the 1-bit view on, a barcode that won't encode: its own red hatch
 *     is drawn by BarcodeNode beneath the 1-bit overlay, which hides it, so
 *     it is drawn again here, above.
 *
 * Drawn above the artwork, like the out-of-bounds outline, with a short tag so
 * the problem is named where it is. The inspector says the same and offers
 * the fix.
 */

import { useMemo } from "react";
import { Group, Rect, Text } from "react-konva";

import { isBarcodeElement, isTextElement, type Element } from "../core/document.ts";
import { layoutText } from "../core/textLayout.ts";
import { boundingBox } from "../editor/snapping.ts";
import { barcodeFailure, InvalidBarcode } from "./BarcodeNode.tsx";
import { measureContext } from "./textMeasure.ts";
import { useInkLossIds } from "./useImageInk.ts";
import { useFontsVersion } from "./useFonts.ts";
import { useT } from "../i18n/react.ts";

const WARN = "#b54708";

export interface ElementWarning {
  id: string;
  message: string;
}

/** Every element on the label that will not print as it looks, in paint order. */
export function useElementWarnings(elements: readonly Element[]): ElementWarning[] {
  const inkLoss = useInkLossIds(elements);
  const fonts = useFontsVersion();
  const t = useT();
  return useMemo(() => {
    void fonts;
    const ctx = measureContext();
    const warnings: ElementWarning[] = [];
    for (const el of elements) {
      if (isTextElement(el) && ctx && layoutText(ctx, el).overflow) {
        warnings.push({ id: el.id, message: t("inspector.warning.textOverflow") });
      } else if (inkLoss.has(el.id)) {
        warnings.push({ id: el.id, message: t("inspector.warning.inkLoss") });
      }
    }
    return warnings;
  }, [elements, inkLoss, fonts, t]);
}

/** Width of the tag text, measured in the font Konva draws it with. */
function textWidth(message: string, fontSize: number): number {
  const ctx = measureContext();
  if (!ctx) return message.length * fontSize * 0.6;
  ctx.font = `bold ${fontSize}px Arial`;
  return ctx.measureText(message).width;
}

interface Props {
  elements: readonly Element[];
  /** Screen pixels per label pixel, so outlines and tags stay a constant size. */
  scale: number;
  /** Draw invalid barcodes' marking too: on when the 1-bit overlay hides it. */
  invalidBarcodes?: boolean;
}

export function ElementWarnings({ elements, scale, invalidBarcodes = false }: Props) {
  const warnings = useElementWarnings(elements);
  const byId = new Map(elements.map((el) => [el.id, el]));
  const fontSize = 12 / scale;
  const pad = 3 / scale;

  return (
    <>
      {invalidBarcodes &&
        elements.filter(isBarcodeElement).map((el) => {
          const reason = barcodeFailure(el);
          if (!reason) return null;
          // Placed exactly as ElementNode places the element: rotated about its centre.
          return (
            <Group
              key={`barcode-${el.id}`}
              x={el.x + el.widthPx / 2}
              y={el.y + el.heightPx / 2}
              offsetX={el.widthPx / 2}
              offsetY={el.heightPx / 2}
              rotation={el.rotation}
              listening={false}
            >
              <InvalidBarcode widthPx={el.widthPx} heightPx={el.heightPx} reason={reason} />
            </Group>
          );
        })}
      {warnings.map(({ id, message }) => {
        const el = byId.get(id);
        if (!el) return null;
        const box = boundingBox(el);
        const tagWidth = textWidth(message, fontSize) + pad * 2;
        const tagHeight = fontSize + pad * 2;
        return (
          <Group key={`warn-${id}`} listening={false}>
            <Rect
              x={box.left}
              y={box.top}
              width={box.right - box.left}
              height={box.bottom - box.top}
              stroke={WARN}
              strokeWidth={2 / scale}
              dash={[4 / scale, 3 / scale]}
            />
            <Rect
              x={box.left}
              y={box.bottom + 2 / scale}
              width={tagWidth}
              height={tagHeight}
              fill="#ffffff"
              stroke={WARN}
              strokeWidth={1 / scale}
              cornerRadius={3 / scale}
            />
            <Text
              x={box.left + pad}
              y={box.bottom + 2 / scale + pad}
              text={message}
              fontSize={fontSize}
              fontStyle="bold"
              fill={WARN}
            />
          </Group>
        );
      })}
    </>
  );
}
