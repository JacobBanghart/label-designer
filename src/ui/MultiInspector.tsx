/**
 * Panel shown when more than one element is selected.
 *
 * Offers the properties every selected element shares (see
 * editor/selectionProps.ts): text styling when all are text, stroke and fill
 * when all are shapes, rotation always. A value that differs across the
 * selection shows as "Mixed" -- an empty field, or a toggle with no side
 * pressed -- and setting it sets it on all of them as one undo step. Then the
 * things that genuinely need several elements: aligning and distributing.
 */

import type { Element, TextAlign, VerticalAlign } from "../core/document.ts";
import { pxToPt, ptToPx, type DisplayUnit } from "../core/units.ts";
import type { AlignEdge, DistributeAxis } from "../editor/align.ts";
import { sharedProperties, type SharedPatch } from "../editor/selectionProps.ts";
import type { EditorAction } from "../editor/store.ts";
import { AlignToLabel } from "./AlignToLabel.tsx";
import { FontPicker } from "./FontPicker.tsx";
import { LengthField } from "./LengthField.tsx";
import { NumberInput } from "./NumberInput.tsx";

interface Props {
  elements: readonly Element[];
  unit: DisplayUnit;
  dpi: number;
  dispatch: (action: EditorAction) => void;
}

const HORIZONTAL: { edge: AlignEdge; label: string }[] = [
  { edge: "left", label: "Left" },
  { edge: "centreX", label: "Center" },
  { edge: "right", label: "Right" },
];

const VERTICAL: { edge: AlignEdge; label: string }[] = [
  { edge: "top", label: "Top" },
  { edge: "centreY", label: "Middle" },
  { edge: "bottom", label: "Bottom" },
];

const AXES: { axis: DistributeAxis; label: string }[] = [
  { axis: "horizontal", label: "Horizontally" },
  { axis: "vertical", label: "Vertically" },
];

const TEXT_ALIGN: { value: TextAlign; label: string }[] = [
  { value: "left", label: "Left" },
  { value: "center", label: "Center" },
  { value: "right", label: "Right" },
];

const TEXT_VERTICAL: { value: VerticalAlign; label: string }[] = [
  { value: "top", label: "Top" },
  { value: "middle", label: "Middle" },
  { value: "bottom", label: "Bottom" },
];

const KIND_NAMES: Record<Element["kind"], [string, string]> = {
  text: ["text", "text"],
  rect: ["rectangle", "rectangles"],
  ellipse: ["ellipse", "ellipses"],
  line: ["line", "lines"],
  arrow: ["arrow", "arrows"],
  freehand: ["drawing", "drawings"],
  image: ["image", "images"],
  barcode: ["barcode", "barcodes"],
};

/** "3 text, 1 rectangle": what is in the selection, in paint order of first sight. */
export function selectionSummary(elements: readonly Element[]): string {
  const counts = new Map<Element["kind"], number>();
  for (const el of elements) counts.set(el.kind, (counts.get(el.kind) ?? 0) + 1);
  return [...counts].map(([kind, n]) => `${n} ${KIND_NAMES[kind][n === 1 ? 0 : 1]}`).join(", ");
}

/** aria-pressed for a toggle over a selection: true, false, or mixed. */
function pressed(value: boolean | null): boolean | "mixed" {
  return value === null ? "mixed" : value;
}

export function MultiInspector({ elements, unit, dpi, dispatch }: Props) {
  const canDistribute = elements.length >= 3;
  const shared = sharedProperties(elements);
  const text = shared.text;
  const patch = (p: SharedPatch, transient = false) =>
    dispatch({ type: "patchSelection", patch: p, transient });
  // Typing into a field is one undo step per visit, as in the single inspector.
  const beginGesture = () => dispatch({ type: "beginGesture" });

  return (
    <div className="inspector multi-inspector">
      <h2>{elements.length} selected</h2>
      <p className="hint multi-summary">{selectionSummary(elements)}</p>

      {text && (
        <>
          <div className="field">
            <span>Font</span>
            <FontPicker value={text.fontFamily} onChange={(fontFamily) => patch({ fontFamily })} />
          </div>

          <div className="field-row" onFocus={beginGesture}>
            <label className="field">
              <span>Size (pt)</span>
              <NumberInput
                min={2}
                max={200}
                step={0.5}
                placeholder="Mixed"
                value={
                  text.fontSizePx === null ? null : Number(pxToPt(text.fontSizePx, dpi).toFixed(1))
                }
                onValueChange={(pt) => patch({ fontSizePx: Math.max(4, ptToPx(pt, dpi)) }, true)}
              />
            </label>
            <RotationField
              rotation={shared.rotation}
              onChange={(r) => patch({ rotation: r }, true)}
            />
          </div>

          <div className="field">
            <span>Style</span>
            <div className="segmented">
              <button
                type="button"
                aria-pressed={pressed(text.bold)}
                className={text.bold ? "active" : text.bold === null ? "mixed" : ""}
                onClick={() => patch({ bold: text.bold !== true })}
              >
                Bold
              </button>
              <button
                type="button"
                aria-pressed={pressed(text.italic)}
                className={text.italic ? "active" : text.italic === null ? "mixed" : ""}
                onClick={() => patch({ italic: text.italic !== true })}
              >
                Italic
              </button>
            </div>
          </div>

          <Segmented
            label="Text align"
            options={TEXT_ALIGN}
            value={text.align}
            onChange={(align) => patch({ align })}
          />
          <Segmented
            label="Vertical align"
            options={TEXT_VERTICAL}
            value={text.verticalAlign}
            onChange={(verticalAlign) => patch({ verticalAlign })}
          />
        </>
      )}

      {shared.strokeWidthPx !== undefined && (
        <div className="field-row" onFocus={beginGesture}>
          <LengthField
            label="Stroke"
            valuePx={shared.strokeWidthPx}
            unit={unit}
            dpi={dpi}
            maxPx={60}
            onChange={(strokeWidthPx) => patch({ strokeWidthPx }, true)}
          />
          <RotationField
            rotation={shared.rotation}
            onChange={(r) => patch({ rotation: r }, true)}
          />
        </div>
      )}

      {shared.filled !== undefined && (
        <Segmented
          label="Fill"
          options={[
            { value: false, label: "Outline" },
            { value: true, label: "Solid" },
          ]}
          value={shared.filled}
          onChange={(filled) => patch({ filled })}
        />
      )}

      {!text && shared.strokeWidthPx === undefined && (
        <div className="field-row" onFocus={beginGesture}>
          <RotationField
            rotation={shared.rotation}
            onChange={(r) => patch({ rotation: r }, true)}
          />
        </div>
      )}

      <div className="field">
        <span>Quick rotate</span>
        <div className="segmented">
          {[0, 90, 180, 270].map((deg) => (
            <button
              key={deg}
              type="button"
              aria-pressed={shared.rotation === deg}
              className={shared.rotation === deg ? "active" : ""}
              onClick={() => patch({ rotation: deg })}
            >
              {deg}&deg;
            </button>
          ))}
        </div>
      </div>

      <AlignToLabel dispatch={dispatch} subject="the selection" />

      <div className="field">
        <span>Align to each other, horizontally</span>
        <div className="segmented">
          {HORIZONTAL.map(({ edge, label }) => (
            <button
              key={edge}
              type="button"
              aria-label={`Align ${label.toLowerCase()} edges`}
              onClick={() => dispatch({ type: "align", edge })}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <span>Align to each other, vertically</span>
        <div className="segmented">
          {VERTICAL.map(({ edge, label }) => (
            <button
              key={edge}
              type="button"
              aria-label={`Align ${label.toLowerCase()}${edge === "centreY" ? "s" : " edges"}`}
              onClick={() => dispatch({ type: "align", edge })}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <span>Distribute</span>
        <div className="segmented">
          {AXES.map(({ axis, label }) => (
            <button
              key={axis}
              type="button"
              disabled={!canDistribute}
              onClick={() => dispatch({ type: "distribute", axis })}
            >
              {label}
            </button>
          ))}
        </div>
        {!canDistribute && <p className="hint">Select three or more to distribute.</p>}
      </div>

      <div className="field-row">
        <button
          type="button"
          onClick={() => dispatch({ type: "duplicate", ids: elements.map((el) => el.id) })}
        >
          Duplicate all
        </button>
      </div>

      <button
        type="button"
        className="danger"
        onClick={() => dispatch({ type: "remove", ids: elements.map((el) => el.id) })}
      >
        Delete {elements.length} elements
      </button>
    </div>
  );
}

function RotationField({
  rotation,
  onChange,
}: {
  rotation: number | null;
  onChange: (rotation: number) => void;
}) {
  return (
    <label className="field">
      <span>Rotation</span>
      <NumberInput step={15} placeholder="Mixed" value={rotation} onValueChange={onChange} />
    </label>
  );
}

/** A one-of-several choice whose value may be mixed (null): nothing pressed. */
function Segmented<T extends string | boolean>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
}) {
  return (
    <div className="field">
      <span>
        {label}
        {value === null && <span className="mixed-note"> · Mixed</span>}
      </span>
      <div className="segmented">
        {options.map((option) => (
          <button
            key={String(option.value)}
            type="button"
            aria-pressed={value === option.value}
            className={value === option.value ? "active" : ""}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}
