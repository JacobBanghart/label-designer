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
import { getLocale, t as translate, type MessageId } from "../i18n/index.ts";
import { useT } from "../i18n/react.ts";

interface Props {
  elements: readonly Element[];
  unit: DisplayUnit;
  dpi: number;
  dispatch: (action: EditorAction) => void;
}

const HORIZONTAL: { edge: AlignEdge; label: MessageId; name: MessageId }[] = [
  { edge: "left", label: "inspector.align.left", name: "inspector.multi.alignLeftEdges" },
  { edge: "centreX", label: "inspector.align.center", name: "inspector.multi.alignCenterEdges" },
  { edge: "right", label: "inspector.align.right", name: "inspector.multi.alignRightEdges" },
];

const VERTICAL: { edge: AlignEdge; label: MessageId; name: MessageId }[] = [
  { edge: "top", label: "inspector.align.top", name: "inspector.multi.alignTopEdges" },
  { edge: "centreY", label: "inspector.align.middle", name: "inspector.multi.alignMiddles" },
  { edge: "bottom", label: "inspector.align.bottom", name: "inspector.multi.alignBottomEdges" },
];

const AXES: { axis: DistributeAxis; label: MessageId }[] = [
  { axis: "horizontal", label: "inspector.multi.horizontally" },
  { axis: "vertical", label: "inspector.multi.vertically" },
];

const TEXT_ALIGN: { value: TextAlign; label: MessageId }[] = [
  { value: "left", label: "inspector.align.left" },
  { value: "center", label: "inspector.align.center" },
  { value: "right", label: "inspector.align.right" },
];

const TEXT_VERTICAL: { value: VerticalAlign; label: MessageId }[] = [
  { value: "top", label: "inspector.align.top" },
  { value: "middle", label: "inspector.align.middle" },
  { value: "bottom", label: "inspector.align.bottom" },
];

/** "{count} rectangles" and the like, per kind. */
const KIND_COUNTS: Record<Element["kind"], MessageId> = {
  text: "inspector.multi.count.text",
  rect: "inspector.multi.count.rect",
  ellipse: "inspector.multi.count.ellipse",
  line: "inspector.multi.count.line",
  arrow: "inspector.multi.count.arrow",
  freehand: "inspector.multi.count.freehand",
  image: "inspector.multi.count.image",
  barcode: "inspector.multi.count.barcode",
};

/** "3 text, 1 rectangle": what is in the selection, in paint order of first sight. */
export function selectionSummary(elements: readonly Element[]): string {
  const counts = new Map<Element["kind"], number>();
  for (const el of elements) counts.set(el.kind, (counts.get(el.kind) ?? 0) + 1);
  const parts = [...counts].map(([kind, count]) => translate(KIND_COUNTS[kind], { count }));
  return new Intl.ListFormat(getLocale(), { type: "unit", style: "short" }).format(parts);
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
  const t = useT();

  return (
    <div className="inspector multi-inspector">
      <h2>{t("inspector.multi.selected", { count: elements.length })}</h2>
      <p className="hint multi-summary">{selectionSummary(elements)}</p>

      {text && (
        <>
          <div className="field">
            <span>{t("inspector.font")}</span>
            <FontPicker value={text.fontFamily} onChange={(fontFamily) => patch({ fontFamily })} />
          </div>

          <div className="field-row" onFocus={beginGesture}>
            <label className="field">
              <span>{t("inspector.sizePt")}</span>
              <NumberInput
                min={2}
                max={200}
                step={0.5}
                placeholder={t("common.mixed")}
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
            <span>{t("inspector.style")}</span>
            <div className="segmented">
              <button
                type="button"
                aria-pressed={pressed(text.bold)}
                className={text.bold ? "active" : text.bold === null ? "mixed" : ""}
                onClick={() => patch({ bold: text.bold !== true })}
              >
                {t("inspector.bold")}
              </button>
              <button
                type="button"
                aria-pressed={pressed(text.italic)}
                className={text.italic ? "active" : text.italic === null ? "mixed" : ""}
                onClick={() => patch({ italic: text.italic !== true })}
              >
                {t("inspector.italic")}
              </button>
            </div>
          </div>

          <Segmented
            label={t("inspector.multi.textAlign")}
            options={TEXT_ALIGN}
            value={text.align}
            onChange={(align) => patch({ align })}
          />
          <Segmented
            label={t("inspector.verticalAlign")}
            options={TEXT_VERTICAL}
            value={text.verticalAlign}
            onChange={(verticalAlign) => patch({ verticalAlign })}
          />
        </>
      )}

      {shared.strokeWidthPx !== undefined && (
        <div className="field-row" onFocus={beginGesture}>
          <LengthField
            label={t("inspector.stroke")}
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
          label={t("inspector.fill")}
          options={[
            { value: false, label: "inspector.outline" },
            { value: true, label: "inspector.solid" },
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
        <span>{t("inspector.quickRotate")}</span>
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

      <AlignToLabel dispatch={dispatch} subject="selection" />

      <div className="field">
        <span>{t("inspector.multi.alignHorizontally")}</span>
        <div className="segmented">
          {HORIZONTAL.map(({ edge, label, name }) => (
            <button
              key={edge}
              type="button"
              aria-label={t(name)}
              onClick={() => dispatch({ type: "align", edge })}
            >
              {t(label)}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <span>{t("inspector.multi.alignVertically")}</span>
        <div className="segmented">
          {VERTICAL.map(({ edge, label, name }) => (
            <button
              key={edge}
              type="button"
              aria-label={t(name)}
              onClick={() => dispatch({ type: "align", edge })}
            >
              {t(label)}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <span>{t("inspector.multi.distribute")}</span>
        <div className="segmented">
          {AXES.map(({ axis, label }) => (
            <button
              key={axis}
              type="button"
              disabled={!canDistribute}
              onClick={() => dispatch({ type: "distribute", axis })}
            >
              {t(label)}
            </button>
          ))}
        </div>
        {!canDistribute && <p className="hint">{t("inspector.multi.distributeHint")}</p>}
      </div>

      <div className="field-row">
        <button
          type="button"
          onClick={() => dispatch({ type: "duplicate", ids: elements.map((el) => el.id) })}
        >
          {t("inspector.multi.duplicateAll")}
        </button>
      </div>

      <button
        type="button"
        className="danger"
        onClick={() => dispatch({ type: "remove", ids: elements.map((el) => el.id) })}
      >
        {t("inspector.multi.deleteAll", { count: elements.length })}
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
  const t = useT();
  return (
    <label className="field">
      <span>{t("inspector.rotation")}</span>
      <NumberInput
        step={15}
        placeholder={t("common.mixed")}
        value={rotation}
        onValueChange={onChange}
      />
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
  options: readonly { value: T; label: MessageId }[];
  value: T | null;
  onChange: (value: T) => void;
}) {
  const t = useT();
  return (
    <div className="field">
      <span>
        {label}
        {value === null && <span className="mixed-note"> · {t("common.mixed")}</span>}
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
            {t(option.label)}
          </button>
        ))}
      </div>
    </div>
  );
}
