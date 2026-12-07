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

const FONTS = ["sans-serif", "serif", "monospace"];
const ALIGNMENTS: { value: TextAlign; label: string }[] = [
  { value: "left", label: "Left" },
  { value: "center", label: "Center" },
  { value: "right", label: "Right" },
];
const VERTICAL: { value: VerticalAlign; label: string }[] = [
  { value: "top", label: "Top" },
  { value: "middle", label: "Middle" },
  { value: "bottom", label: "Bottom" },
];

export function Inspector({ element, unit, dpi, variables, preview, dispatch }: Props) {
  const update = (patch: Partial<TextElement>, transient = false) =>
    dispatch({ type: "update", id: element.id, patch, transient });
  const coarse = useCoarsePointer();

  return (
    <div className="inspector">
      <h2>Text</h2>

      {/* Each visit to the field is its own undo step, typed as one gesture. */}
      <div onFocus={() => dispatch({ type: "beginGesture" })}>
        <BindingField
          variables={variables}
          preview={preview}
          binding={element.binding}
          onChange={(binding) => update({ binding })}
          valueLabel="Content"
          value={element.text}
          onValueChange={(text) => update({ text }, true)}
          multiline
        />
      </div>

      <TextFit element={element} dpi={dpi} onShrinkToFit={(on) => update({ shrinkToFit: on })} />

      <GeometryFields element={element} unit={unit} dpi={dpi} dispatch={dispatch} />

      <div className="field-row">
        <label className="field">
          {/* Points, not device pixels: type is universally specified in pt,
              and "62px" is meaningless without knowing the DPI. */}
          <span>Size (pt)</span>
          <NumberInput
            min={2}
            max={200}
            step={0.5}
            value={Number(pxToPt(element.fontSizePx, dpi).toFixed(1))}
            onValueChange={(pt) => update({ fontSizePx: Math.max(4, ptToPx(pt, dpi)) })}
          />
        </label>

        <label className="field">
          <span>Rotation</span>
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

      <label className="field">
        <span>Font</span>
        <select
          value={element.fontFamily}
          onChange={(event) => update({ fontFamily: event.target.value })}
        >
          {FONTS.map((font) => (
            <option key={font} value={font}>
              {font}
            </option>
          ))}
        </select>
      </label>

      <div className="field">
        <span>Align</span>
        <div className="segmented">
          {ALIGNMENTS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              aria-pressed={element.align === value}
              className={element.align === value ? "active" : ""}
              onClick={() => update({ align: value })}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <span>Vertical align</span>
        <div className="segmented">
          {VERTICAL.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              aria-pressed={element.verticalAlign === value}
              className={element.verticalAlign === value ? "active" : ""}
              onClick={() => update({ verticalAlign: value })}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <span>Style</span>
        <div className="segmented">
          <button
            type="button"
            aria-pressed={element.bold}
            className={element.bold ? "active" : ""}
            onClick={() => update({ bold: !element.bold })}
          >
            Bold
          </button>
          <button
            type="button"
            aria-pressed={element.italic}
            className={element.italic ? "active" : ""}
            onClick={() => update({ italic: !element.italic })}
          >
            Italic
          </button>
        </div>
      </div>

      <div className="field">
        <span>Quick rotate</span>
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
          Send back
        </button>
        <button
          type="button"
          onClick={() => dispatch({ type: "reorder", id: element.id, direction: "forward" })}
        >
          Bring forward
        </button>
      </div>

      <button
        type="button"
        className="danger"
        onClick={() => dispatch({ type: "remove", ids: [element.id] })}
      >
        Delete element
      </button>
    </div>
  );
}
