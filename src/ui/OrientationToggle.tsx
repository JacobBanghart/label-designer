/**
 * Which way round the label is: "Wide" or "Tall".
 *
 * This was one button reading "Rotate canvas (portrait)". On 2x1 stock, whose
 * natural orientation is wider than tall, "portrait" named the opposite of
 * what was on screen, and the button did not say whether the word was the
 * current state or what clicking would do. Two segments named after what you
 * can see answer both: the pressed one is how the label is now, the other is
 * what clicking it turns the label into.
 *
 * Always rendered, disabled for round stock (which has no orientation), so the
 * toolbar does not rearrange itself when the size changes.
 */

import {
  documentGeometry,
  documentStock,
  supportsOrientation,
  type Orientation,
} from "../core/label.ts";
import type { LabelDocument } from "../core/document.ts";
import { useT } from "../i18n/react.ts";

type Shape = "wide" | "tall";

/** Whether `orientation` makes this stock wider or taller than it is long. */
export function shapeOf(
  doc: Pick<LabelDocument, "sizeId" | "customSize" | "dpi">,
  orientation: Orientation,
): Shape {
  const geometry = documentGeometry({ ...doc, orientation });
  return geometry.widthPx >= geometry.heightPx ? "wide" : "tall";
}

interface Props {
  doc: LabelDocument;
  onChange: (orientation: Orientation) => void;
}

export function OrientationToggle({ doc, onChange }: Props) {
  const enabled = supportsOrientation(documentStock(doc));
  const current = shapeOf(doc, doc.orientation);
  const other: Orientation = doc.orientation === "portrait" ? "landscape" : "portrait";
  const t = useT();

  return (
    <div
      className="segmented orientation-toggle"
      role="group"
      aria-label={t("inspector.orientation")}
    >
      {(["wide", "tall"] as const).map((shape) => {
        const pressed = enabled && current === shape;
        return (
          <button
            key={shape}
            type="button"
            className={pressed ? "active" : ""}
            aria-pressed={pressed}
            disabled={!enabled}
            onClick={() => {
              if (!pressed) onChange(other);
            }}
            title={
              !enabled
                ? documentStock(doc).shape === "round"
                  ? t("inspector.orientation.round")
                  : t("inspector.orientation.square")
                : pressed
                  ? t("inspector.orientation.now", { shape })
                  : t("inspector.orientation.turn", { shape })
            }
          >
            {shape === "wide" ? t("inspector.orientation.wide") : t("inspector.orientation.tall")}
          </button>
        );
      })}
    </div>
  );
}
