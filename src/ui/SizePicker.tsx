/**
 * The toolbar's Size control: a menu of presets and recently used custom
 * sizes, and "Custom size…", which opens a small dialog for any width x
 * height, round stock and die-cut corner radius. The printer's resolution is
 * not here: it belongs to the printer (Printer tab), not to a label.
 *
 * Names follow the label's orientation, so a 4x6 turned wide reads 6" x 4"
 * here and in the library -- the same thing the rulers show.
 */

import { useCallback, useId, useRef, useState } from "react";

import type { LabelDocument } from "../core/document.ts";
import {
  chooseStock,
  CUSTOM_SIZE_ID,
  type CustomLabelSize,
  type LabelSizeId,
} from "../core/label.ts";
import type { DisplayUnit } from "../core/units.ts";
import { formatNumber } from "../i18n/index.ts";
import { useT } from "../i18n/react.ts";
import { Modal } from "./Modal.tsx";
import { NumberInput, parseNumberDraft } from "./NumberInput.tsx";
import { useMediaQuery } from "./useMediaQuery.ts";
import { StockLibraryDialog } from "./StockLibrary.tsx";
import { isSelectConfirmKey, isSelectNavigationKey } from "./selectKeys.ts";
import {
  CUSTOM_OPTION,
  LIBRARY_OPTION,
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
  /** On-screen stock (width x height as it appears now). */
  onStock: (size: CustomLabelSize) => void;
  /** The select's id; a second picker (the phone's More sheet) needs its own. */
  id?: string;
}

export function SizePicker({ doc, unit, onPreset, onStock, id = "size" }: Props) {
  const t = useT();
  const [recent, remember] = useRecentSizes();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  /**
   * A dialog option the keyboard stepped onto, shown as chosen and opened by
   * Enter or Space rather than on arrival (see selectKeys.ts).
   */
  const [pending, setPending] = useState<"dialog" | "library" | null>(null);
  /** The key being handled steps the closed select: its `change` is a step. */
  const stepping = useRef(false);
  const menu = sizeMenu(doc, recent);
  const openDialog = (which: "dialog" | "library") =>
    which === "dialog" ? setDialogOpen(true) : setLibraryOpen(true);
  const roomy = useMediaQuery(ROOMY_TOOLBAR);

  return (
    <>
      <label htmlFor={id}>{t("library.sizePicker.label")}</label>
      <select
        id={id}
        value={
          pending === "dialog" ? CUSTOM_OPTION : pending === "library" ? LIBRARY_OPTION : menu.value
        }
        title={t("library.sizePicker.title")}
        onKeyDown={(event) => {
          if (pending && isSelectConfirmKey(event.key)) {
            event.preventDefault();
            setPending(null);
            openDialog(pending);
            return;
          }
          if (pending && event.key === "Escape") setPending(null);
          stepping.current = isSelectNavigationKey(event);
        }}
        onKeyUp={() => {
          stepping.current = false;
        }}
        onBlur={() => setPending(null)}
        onChange={(event) => {
          const choice = readSizeMenu(event.target.value, recent);
          const stepped = stepping.current;
          stepping.current = false;
          setPending(null);
          if (choice.kind === "dialog" || choice.kind === "library") {
            if (stepped) setPending(choice.kind);
            else openDialog(choice.kind);
            return;
          }
          if (choice.kind === "preset") onPreset(choice.sizeId);
          else if (choice.kind === "custom") {
            remember(choice.stock);
            onStock(onScreen(choice.stock, doc.orientation));
          }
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
        {menu.library.length > 0 && (
          <optgroup label={t("library.sizePicker.stockGroup")}>
            {menu.library.map((option) => (
              <option key={option.value} value={option.value} title={option.title}>
                {option.value === menu.value && !roomy && option.short
                  ? option.short
                  : option.label}
              </option>
            ))}
          </optgroup>
        )}
        {menu.custom.length > 0 && (
          <optgroup label={t("library.sizePicker.customGroup")}>
            {menu.custom.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </optgroup>
        )}
        <option value={LIBRARY_OPTION}>{t("library.sizePicker.browse")}</option>
        <option value={CUSTOM_OPTION}>{t("library.sizePicker.custom")}</option>
      </select>
      {libraryOpen && (
        <StockLibraryDialog
          current={doc.sizeId}
          onClose={() => setLibraryOpen(false)}
          onPick={(sizeId) => {
            setLibraryOpen(false);
            onPreset(sizeId);
          }}
        />
      )}
      {dialogOpen && (
        <CustomSizeDialog
          doc={doc}
          unit={unit}
          onClose={() => setDialogOpen(false)}
          onApply={(size) => {
            setDialogOpen(false);
            const chosen = chooseStock(size, doc.orientation);
            if (chosen.sizeId === CUSTOM_SIZE_ID && chosen.customSize) remember(chosen.customSize);
            onStock(size);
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
  onApply: (size: CustomLabelSize) => void;
}

function CustomSizeDialog({ doc, unit, onClose, onApply }: DialogProps) {
  const t = useT();
  const sizeUnit = sizeUnitFor(unit);
  const [form, setForm] = useState<SizeForm>(() => formFromDocument(doc, sizeUnit));
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  const step = sizeUnit === "mm" ? 0.1 : 0.01;
  // The form keeps what was typed; NumberInput shows it in the language's
  // notation and takes a decimal comma or a dot.
  const value = (text: string) => parseNumberDraft(text);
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
          if (result.ok) onApply(result.size);
          else setError(result.reason);
        }}
      >
        <h2 id={`${id}-title`}>{t("library.customSize.title")}</h2>

        <div
          className="segmented size-dialog-shape"
          role="group"
          aria-label={t("library.customSize.shape")}
        >
          {(["rect", "round"] as const).map((shape) => (
            <button
              key={shape}
              type="button"
              className={form.shape === shape ? "active" : ""}
              aria-pressed={form.shape === shape}
              onClick={() => set({ shape })}
            >
              {shape === "rect" ? t("library.customSize.rect") : t("library.customSize.round")}
            </button>
          ))}
        </div>

        <div className="field-row">
          <label className="field">
            <span>
              {round
                ? t("library.customSize.diameter", { unit: sizeUnit })
                : t("library.customSize.width", { unit: sizeUnit })}
            </span>
            <NumberInput
              step={step}
              value={value(form.width)}
              aria-invalid={error !== null}
              aria-describedby={error ? `${id}-error` : `${id}-limits`}
              onValueChange={(next) => set({ width: String(next) })}
            />
          </label>
          {!round && (
            <label className="field">
              <span>{t("library.customSize.height", { unit: sizeUnit })}</span>
              <NumberInput
                step={step}
                value={value(form.height)}
                aria-invalid={error !== null}
                aria-describedby={error ? `${id}-error` : `${id}-limits`}
                onValueChange={(next) => set({ height: String(next) })}
              />
            </label>
          )}
        </div>
        {!round && (
          <label className="field">
            <span>{t("library.customSize.radius", { unit: sizeUnit })}</span>
            <NumberInput
              step={step}
              min={0}
              value={value(form.radius)}
              onValueChange={(next) => set({ radius: String(next) })}
            />
          </label>
        )}
        <p className="hint" id={`${id}-limits`}>
          {round
            ? t("library.customSize.limitsRound", {
                min: formatNumber(sizeUnit === "mm" ? 12.7 : 0.5),
                max: formatNumber(sizeUnit === "mm" ? 304.8 : 12),
                unit: sizeUnit,
              })
            : t("library.customSize.limits", {
                min: formatNumber(sizeUnit === "mm" ? 12.7 : 0.5),
                max: formatNumber(sizeUnit === "mm" ? 304.8 : 12),
                unit: sizeUnit,
              })}
        </p>

        {error && (
          <p className="error size-dialog-error" id={`${id}-error`} role="alert">
            {error}
          </p>
        )}

        <div className="size-dialog-actions">
          <button type="button" onClick={onClose}>
            {t("library.cancel")}
          </button>
          <button type="submit" className="primary">
            {t("library.customSize.apply")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
