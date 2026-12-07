/**
 * Konva rendering for barcodes.
 *
 * Unlike every other node here, this does NOT mirror the rasterizer -- it calls
 * exactly the same `layoutBarcode` and draws exactly the rectangles it returns.
 * Text and shapes can tolerate a pixel of drift between screen and print; a
 * barcode cannot, because the failure mode is a symbol that scans as the wrong
 * value or not at all.
 *
 * When a barcode cannot be laid out it renders an explanation instead of an
 * approximation, matching the rasterizer's refusal to draw anything.
 */

import { useLayoutEffect, useRef, useState } from "react";
import { Group, Label, Line, Rect, Tag, Text } from "react-konva";
import type Konva from "konva";

import { layoutBarcode } from "../core/barcode/index.ts";
import type { BarcodeElement } from "../core/document.ts";
import { hatchSegments } from "./hatch.ts";

const INK = "#000000";
const WARN = "#b42318";

interface Props {
  element: BarcodeElement;
}

export function BarcodeNode({ element }: Props) {
  const { widthPx, heightPx } = element;

  const result = layoutBarcode(
    { symbology: element.symbology, value: element.value, ecc: element.ecc },
    { widthPx, heightPx },
  );

  if (!result.ok) {
    return <InvalidBarcode widthPx={widthPx} heightPx={heightPx} reason={result.error} />;
  }

  const { layout } = result;
  const captionSize = Math.min(layout.moduleSizePx * 7, heightPx * 0.22);
  const showCaption = element.showText && element.symbology !== "qr" && captionSize >= 6;
  // The caption eats into the bars rather than overflowing the box, so what the
  // element occupies on the label is exactly its declared size.
  const barHeight = showCaption ? layout.heightPx - captionSize : layout.heightPx;

  return (
    <Group>
      {/* Opaque ground: the quiet zone has to be white, not whatever is behind. */}
      <Rect
        x={layout.offsetX}
        y={layout.offsetY}
        width={layout.widthPx}
        height={layout.heightPx}
        fill="#ffffff"
      />
      {layout.bars.map((bar, i) => (
        <Rect
          key={i}
          x={layout.offsetX + bar.x}
          y={layout.offsetY + bar.y}
          width={bar.w}
          height={element.symbology === "qr" ? bar.h : Math.max(1, barHeight)}
          fill={INK}
          listening={false}
        />
      ))}
      {showCaption && (
        <Text
          x={layout.offsetX}
          y={layout.offsetY + barHeight}
          width={layout.widthPx}
          height={captionSize}
          text={element.value}
          fontSize={captionSize}
          fontFamily="monospace"
          fill={INK}
          align="center"
          verticalAlign="bottom"
          listening={false}
        />
      )}
      {/* Whole-box hit area, so thin bars are still easy to grab. */}
      <Rect width={widthPx} height={heightPx} fill="transparent" />
    </Group>
  );
}

/**
 * What an unencodable barcode looks like on the canvas: the box it will leave
 * blank, hatched in red, with the reason on a solid tag.
 *
 * This used to be a dashed outline over a 4% tint, which vanished over any
 * dark artwork behind it. The tag is opaque and the hatch is drawn at full
 * strength, so it reads over anything -- the user needs to know this box will
 * print blank before they run a batch.
 */
function InvalidBarcode({
  widthPx,
  heightPx,
  reason,
}: {
  widthPx: number;
  heightPx: number;
  reason: string;
}) {
  const spacing = Math.max(8, Math.round(Math.min(widthPx, heightPx) / 6));
  // Cut to the box in the geometry itself: Konva's bounds ignore a clip, so
  // overhanging lines stretched the selection box well past the element.
  const hatch = hatchSegments(widthPx, heightPx, spacing);
  const fontSize = Math.max(10, Math.min(widthPx / 22, heightPx / 3.5));
  const textWidth = Math.max(40, Math.min(widthPx - 8, fontSize * 24));

  // The wrapped text's height is only known once Konva has laid it out.
  const textRef = useRef<Konva.Text>(null);
  const [textHeight, setTextHeight] = useState(fontSize * 1.6);
  useLayoutEffect(() => {
    if (textRef.current) setTextHeight(textRef.current.height());
  }, [reason, fontSize, textWidth]);

  return (
    <Group>
      <Rect width={widthPx} height={heightPx} fill="rgba(255, 255, 255, 0.55)" />
      <Group listening={false}>
        {hatch.map((points, i) => (
          <Line key={i} points={points} stroke={WARN} strokeWidth={1.5} opacity={0.7} />
        ))}
      </Group>
      <Rect width={widthPx} height={heightPx} stroke={WARN} strokeWidth={3} dash={[10, 6]} />
      <Label x={(widthPx - textWidth) / 2} y={(heightPx - textHeight) / 2} listening={false}>
        <Tag
          fill="#ffffff"
          stroke={WARN}
          strokeWidth={1}
          cornerRadius={3}
          pointerDirection="none"
        />
        <Text
          ref={textRef}
          text={`Will not print: ${reason}`}
          fontSize={fontSize}
          fontStyle="bold"
          fill={WARN}
          padding={Math.round(fontSize * 0.35)}
          width={textWidth}
          align="center"
          wrap="word"
        />
      </Label>
    </Group>
  );
}
