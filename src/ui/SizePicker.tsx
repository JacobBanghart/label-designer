/**
 * The toolbar's Size control: a menu of presets and recently used custom
 * sizes, and "Custom size / DPI…", which opens a small dialog for any
 * width x height, round stock, die-cut corner radius and the printer's
 * resolution.
 *
 * Names follow the label's orientation, so a 4x6 turned wide reads 6" x 4"
 * here and in the library -- the same thing the rulers show.
 */

import { useCallback, useId, useState } from "react";

import type { LabelDocument } from "../core/document.ts";
import {
  chooseStock,
  CUSTOM_SIZE_ID,
  type CustomLabelSize,
  type LabelSizeId,
} from "../core/label.ts";
import { SUPPORTED_DPIS, type DisplayUnit } from "../core/units.ts";
import { Modal } from "./Modal.tsx";
import { useMediaQuery } from "./useMediaQuery.ts";
import {
  CUSTOM_OPTION,
  formFromDocument,
  onScreen,
  parseRecentSizes,
  readSizeForm,
  readSizeMenu,
  rememberSize,
  sizeMenu,
  sizeUnitFor,
  type SizeForm,
} from "./sizeForm.ts";

const RECENT_KEY = "label-designer:recent-sizes";
/** Wide enough for the closed menu to say what the stock is for; app.css agrees. */
const ROOMY_TOOLBAR = "(min-width: 1440px)";

function loadRecent(): CustomLabelSize[] {
  try {
    return parseRecentSizes(JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]"));
  } catch {
    return [];
  }
}

/** Recently used custom sizes, kept per browser like the Units preference. */
function useRecentSizes(): [CustomLabelSize[], (stock: CustomLabelSize) => void] {
  const [recent, setRecent] = useState(loadRecent);
  const remember = useCallback((stock: CustomLabelSize) => {
    setRecent((current) => {
      const next = rememberSize(current, stock);
      try {
        localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {
        // A forgotten shortcut is not worth surfacing.
      }
      return next;
    });
  }, []);
  return [recent, remember];
}

interface Props {
  doc: LabelDocument;
  unit: DisplayUnit;
  onPreset: (sizeId: LabelSizeId) => void;
  /** On-screen stock (width x height as it appears now) and the DPI to use. */
  onStock: (size: CustomLabelSize, dpi: number) => void;
  /** The select's id; a second picker (the phone's More sheet) needs its own. */
  id?: string;
}

export function SizePicker({ doc, unit, onPreset, onStock, id = "size" }: Props) {
  const [recent, remember] = useRecentSizes();
  const [dialogOpen, setDialogOpen] = useState(false);
  const menu = sizeMenu(doc, recent);
  const roomy = useMediaQuery(ROOMY_TOOLBAR);

  return (
    <>
      <label htmlFor={id}>Size</label>
      <select
        id={id}
        value={menu.value}
        title={`Label stock, printed at ${doc.dpi} DPI. Custom size / DPI sets any other size, or the printer's resolution.`}
        onChange={(event) => {
          const choice = readSizeMenu(event.target.value, recent);
          if (choice.kind === "preset") onPreset(choice.sizeId);
          else if (choice.kind === "custom") {
            remember(choice.stock);
            onStock(onScreen(choice.stock, doc.orientation), doc.dpi);
          } else if (choice.kind === "dialog") setDialogOpen(true);
        }}
      >
        {menu.presets.map((option) => (
          <option key={option.value} value={option.value} title={option.title}>
            {/* The closed menu shows the chosen option's text. Below 1440px the
                toolbar row has room for the size only; the list still names
                every stock, and the canvas header names the chosen one. */}
            {option.value === menu.value && !roomy && option.short ? option.short : option.label}
          </option>
        ))}
        {menu.custom.length > 0 && (
          <optgroup label="Custom">
            {menu.custom.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </optgroup>
        )}
        <option value={CUSTOM_OPTION}>Custom size / DPI…</option>
      </select>
      {dialogOpen && (
        <CustomSizeDialog
          doc={doc}
          unit={unit}
          onClose={() => setDialogOpen(false)}
          onApply={(size, dpi) => {
            setDialogOpen(false);
            const chosen = chooseStock(size, doc.orientation);
            if (chosen.sizeId === CUSTOM_SIZE_ID && chosen.customSize) remember(chosen.customSize);
            onStock(size, dpi);
          }}
        />
      )}
    </>
  );
}

interface DialogProps {
  doc: LabelDocument;
  unit: DisplayUnit;
  onClose: () => void;
  onApply: (size: CustomLabelSize, dpi: number) => void;
}

function CustomSizeDialog({ doc, unit, onClose, onApply }: DialogProps) {
  const sizeUnit = sizeUnitFor(unit);
  const [form, setForm] = useState<SizeForm>(() => formFromDocument(doc, sizeUnit));
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  const step = sizeUnit === "mm" ? "0.1" : "0.01";
  const round = form.shape === "round";

  const set = (patch: Partial<SizeForm>) => {
    setForm((current) => ({ ...current, ...patch }));
    setError(null);
  };

  return (
    <Modal className="size-dialog" labelledBy={`${id}-title`} onClose={onClose}>
      <form
        className="size-dialog-inner"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const result = readSizeForm(form, sizeUnit);
          if (result.ok) onApply(result.size, form.dpi);
          else setError(result.reason);
        }}
      >
        <h2 id={`${id}-title`}>Label size</h2>

        <div className="segmented size-dialog-shape" role="group" aria-label="Shape">
          {(["rect", "round"] as const).map((shape) => (
            <button
              key={shape}
              type="button"
              className={form.shape === shape ? "active" : ""}
              aria-pressed={form.shape === shape}
              onClick={() => set({ shape })}
            >
              {shape === "rect" ? "Rectangle" : "Round"}
            </button>
          ))}
        </div>

        <div className="field-row">
          <label className="field">
            <span>
              {round ? "Diameter" : "Width"} ({sizeUnit})
            </span>
            <input
              type="number"
              inputMode="decimal"
              step={step}
              value={form.width}
              aria-invalid={error !== null}
              aria-describedby={error ? `${id}-error` : `${id}-limits`}
              onChange={(event) => set({ width: event.target.value })}
            />
          </label>
          {!round && (
            <label className="field">
              <span>Height ({sizeUnit})</span>
              <input
                type="number"
                inputMode="decimal"
                step={step}
                value={form.height}
                aria-invalid={error !== null}
                aria-describedby={error ? `${id}-error` : `${id}-limits`}
                onChange={(event) => set({ height: event.target.value })}
              />
            </label>
          )}
        </div>
        {!round && (
          <label className="field">
            <span>Corner radius ({sizeUnit}, optional)</span>
            <input
              type="number"
              inputMode="decimal"
              step={step}
              min="0"
              value={form.radius}
              onChange={(event) => set({ radius: event.target.value })}
            />
          </label>
        )}
        <p className="hint" id={`${id}-limits`}>
          As on screen, {sizeUnit === "mm" ? "12.7 to 304.8 mm" : "0.5 to 12 in"} a side.
          {round ? "" : " Nothing prints in rounded corners."}
        </p>

        <label className="field">
          <span>Printer resolution</span>
          <select
            value={form.dpi}
            aria-describedby={`${id}-dpi`}
            onChange={(event) => set({ dpi: Number(event.target.value) })}
          >
            {SUPPORTED_DPIS.map((dpi) => (
              <option key={dpi} value={dpi}>
                {dpi} DPI{dpi === 203 ? " (most desktop printers)" : ""}
              </option>
            ))}
          </select>
        </label>
        <p className="hint" id={`${id}-dpi`}>
          Match your printer; it is on its label or spec sheet.
          {form.dpi !== doc.dpi
            ? " Changing it converts this design, so it prints at the same physical size."
            : ""}
        </p>

        {error && (
          <p className="error size-dialog-error" id={`${id}-error`} role="alert">
            {error}
          </p>
        )}

        <div className="size-dialog-actions">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary">
            Apply
          </button>
        </div>
      </form>
    </Modal>
  );
}
