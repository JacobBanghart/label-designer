/**
 * Property panel for drawing elements.
 *
 * Deliberately sparse: 1-bit output means there is no colour, no opacity, and
 * no gradient to expose. Thickness, fill, and corner radius is the whole
 * vocabulary.
 */

import { isFilledShape, isPolylineElement, type ShapeElement } from "../core/document.ts";
import type { EditorAction } from "../editor/store.ts";
import type { DisplayUnit } from "../core/units.ts";
import { GeometryFields } from "./GeometryFields.tsx";
import { LengthField } from "./LengthField.tsx";
import { FieldGroup } from "./FieldGroup.tsx";
import type { MessageId } from "../i18n/index.ts";
import { useT } from "../i18n/react.ts";

interface Props {
  element: ShapeElement;
  unit: DisplayUnit;
  dpi: number;
  dispatch: (action: EditorAction) => void;
}

const LABELS: Record<ShapeElement["kind"], MessageId> = {
  rect: "inspector.shape.rect",
  ellipse: "inspector.shape.ellipse",
  line: "inspector.shape.line",
  arrow: "inspector.shape.arrow",
  freehand: "inspector.shape.freehand",
};

export function ShapeInspector({ element, unit, dpi, dispatch }: Props) {
  const update = (patch: Partial<ShapeElement>) =>
    dispatch({ type: "update", id: element.id, patch });
  const t = useT();

  return (
    <div className="inspector">
      <h2>{t(LABELS[element.kind])}</h2>

      <GeometryFields element={element} unit={unit} dpi={dpi} dispatch={dispatch} />

      <div className="field-row">
        <LengthField
          label={t("inspector.stroke")}
          valuePx={element.strokeWidthPx}
          unit={unit}
          dpi={dpi}
          maxPx={60}
          onChange={(strokeWidthPx) => update({ strokeWidthPx })}
        />

        <label className="field">
          <span>{t("inspector.rotation")}</span>
          <input
            type="number"
            step={15}
            value={element.rotation}
            onChange={(event) => update({ rotation: Number(event.target.value) || 0 })}
          />
        </label>
      </div>

      {isFilledShape(element) && (
        <FieldGroup label={t("inspector.fill")}>
          <div className="segmented">
            <button
              type="button"
              aria-pressed={!element.filled}
              className={!element.filled ? "active" : ""}
              onClick={() => update({ filled: false })}
            >
              {t("inspector.outline")}
            </button>
            <button
              type="button"
              aria-pressed={element.filled}
              className={element.filled ? "active" : ""}
              onClick={() => update({ filled: true })}
            >
              {t("inspector.solid")}
            </button>
          </div>
        </FieldGroup>
      )}

      {element.kind === "rect" && (
        <LengthField
          label={t("inspector.shape.cornerRadius")}
          valuePx={element.cornerRadiusPx}
          unit={unit}
          dpi={dpi}
          maxPx={Math.round(Math.min(element.widthPx, element.heightPx) / 2)}
          onChange={(cornerRadiusPx) => update({ cornerRadiusPx })}
        />
      )}

      {element.kind === "arrow" && (
        <LengthField
          label={t("inspector.shape.arrowhead")}
          valuePx={element.arrowHeadPx}
          unit={unit}
          dpi={dpi}
          maxPx={120}
          onChange={(arrowHeadPx) => update({ arrowHeadPx })}
        />
      )}

      {isPolylineElement(element) && (
        <p className="hint">{t("inspector.shape.points", { count: element.points.length / 2 })}</p>
      )}

      <div className="field-row">
        <button
          type="button"
          onClick={() => dispatch({ type: "reorder", id: element.id, direction: "backward" })}
        >
          {t("inspector.sendBack")}
        </button>
        <button
          type="button"
          onClick={() => dispatch({ type: "reorder", id: element.id, direction: "forward" })}
        >
          {t("inspector.bringForward")}
        </button>
      </div>

      <button
        type="button"
        className="danger"
        onClick={() => dispatch({ type: "remove", ids: [element.id] })}
      >
        {t("inspector.deleteElement")}
      </button>
    </div>
  );
}
