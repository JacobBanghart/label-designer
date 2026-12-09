/**
 * Property panel for the selected element.
 *
 * Text edits are transient so that typing a sentence collapses into one undo
 * step per focus, not one per keystroke.
 */

import type { TextAlign, TextElement, VerticalAlign } from "../core/document.ts";
import type { EditorAction } from "../editor/store.ts";
import { pxToPt, ptToPx, type DisplayUnit } from "../core/units.ts";
import { GeometryFields } from "./GeometryFields.tsx";
import { NumberInput } from "./NumberInput.tsx";
import { BindingField, type PreviewRecord } from "./BindingField.tsx";
import { TextFit } from "./TextFit.tsx";
import { useCoarsePointer } from "./useCoarsePointer.ts";
import { textGestureTip } from "./pointerCopy.ts";
import { FontPicker } from "./FontPicker.tsx";
import type { MessageId } from "../i18n/index.ts";
import { useT } from "../i18n/react.ts";

interface Props {
  element: TextElement;
  unit: DisplayUnit;
  dpi: number;
  /** Merge variable names available to bind the content to. */
  variables: readonly string[];
  /** The record the canvas is previewing, if any. */
  preview?: PreviewRecord;
  dispatch: (action: EditorAction) => void;
}

const ALIGNMENTS: { value: TextAlign; label: MessageId }[] = [
  { value: "left", label: "inspector.align.left" },
  { value: "center", label: "inspector.align.center" },
  { value: "right", label: "inspector.align.right" },
];
const VERTICAL: { value: VerticalAlign; label: MessageId }[] = [
  { value: "top", label: "inspector.align.top" },
  { value: "middle", label: "inspector.align.middle" },
  { value: "bottom", label: "inspector.align.bottom" },
];

export function Inspector({ element, unit, dpi, variables, preview, dispatch }: Props) {
  const update = (patch: Partial<TextElement>, transient = false) =>
    dispatch({ type: "update", id: element.id, patch, transient });
  const coarse = useCoarsePointer();
  const t = useT();

  return (
    <div className="inspector">
      <h2>{t("inspector.text.title")}</h2>

      {/* Each visit to the field is its own undo step, typed as one gesture. */}
      <div onFocus={() => dispatch({ type: "beginGesture" })}>
        <BindingField
          variables={variables}
          preview={preview}
          binding={element.binding}
          onChange={(binding) => update({ binding })}
          valueLabel={t("inspector.text.content")}
          value={element.text}
          onValueChange={(text) => update({ text }, true)}
          multiline
        />
      </div>

      <TextFit element={element} dpi={dpi} onFit={(patch) => update(patch)} />

      <GeometryFields element={element} unit={unit} dpi={dpi} dispatch={dispatch} />

      <div className="field-row">
        <label className="field">
          {/* Points, not device pixels: type is universally specified in pt,
              and "62px" is meaningless without knowing the DPI. */}
          <span>{t("inspector.sizePt")}</span>
          <NumberInput
            min={2}
            max={200}
            step={0.5}
            value={Number(pxToPt(element.fontSizePx, dpi).toFixed(1))}
            onValueChange={(pt) => update({ fontSizePx: Math.max(4, ptToPx(pt, dpi)) })}
          />
        </label>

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
      {/* The scroll and Enter gestures have no other on-screen trace. */}
      <p className="hint">{textGestureTip(coarse)}</p>

      <div className="field">
        <span>{t("inspector.font")}</span>
        <FontPicker value={element.fontFamily} onChange={(fontFamily) => update({ fontFamily })} />
      </div>

      <div className="field">
        <span>{t("inspector.text.align")}</span>
        <div className="segmented">
          {ALIGNMENTS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              aria-pressed={element.align === value}
              className={element.align === value ? "active" : ""}
              onClick={() => update({ align: value })}
            >
              {t(label)}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <span>{t("inspector.verticalAlign")}</span>
        <div className="segmented">
          {VERTICAL.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              aria-pressed={element.verticalAlign === value}
              className={element.verticalAlign === value ? "active" : ""}
              onClick={() => update({ verticalAlign: value })}
            >
              {t(label)}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <span>{t("inspector.style")}</span>
        <div className="segmented">
          <button
            type="button"
            aria-pressed={element.bold}
            className={element.bold ? "active" : ""}
            onClick={() => update({ bold: !element.bold })}
          >
            {t("inspector.bold")}
          </button>
          <button
            type="button"
            aria-pressed={element.italic}
            className={element.italic ? "active" : ""}
            onClick={() => update({ italic: !element.italic })}
          >
            {t("inspector.italic")}
          </button>
        </div>
      </div>

      <div className="field">
        <span>{t("inspector.quickRotate")}</span>
        <div className="segmented">
          {[0, 90, 180, 270].map((deg) => (
            <button
              key={deg}
              type="button"
              aria-pressed={element.rotation === deg}
              className={element.rotation === deg ? "active" : ""}
              onClick={() => update({ rotation: deg })}
            >
              {deg}&deg;
            </button>
          ))}
        </div>
      </div>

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
