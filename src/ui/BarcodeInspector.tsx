/**
 * Property panel for barcodes.
 *
 * Symbology, error correction and the caption are DESIGN. The value is DATA,
 * and can come either from this box or from a merge variable. Keeping that line
 * visible in the UI is what makes "bind a barcode to a column" comprehensible
 * rather than magic.
 *
 * Any problem with the current value is reported here in full. A barcode is the
 * one element that refuses to print rather than degrading, so the reason has to
 * be somewhere the user will actually look.
 */

import {
  code128MinModuleDots,
  GS1_LOGISTICS_MIN_X_MM,
  gs1MinModuleDots,
  isSquareSymbology,
  isTwoDimensional,
  layoutBarcode,
  SYMBOLOGIES,
  SYMBOLOGY_LABELS,
  type QrEcc,
  type Symbology,
} from "../core/barcode/index.ts";
import { symbologyName } from "../editor/barcodeName.ts";
import type { BarcodeElement, LabelDocument } from "../core/document.ts";
import type { DisplayUnit } from "../core/units.ts";
import type { EditorAction } from "../editor/store.ts";
import { GeometryFields } from "./GeometryFields.tsx";
import { BindingField, boundValue, type PreviewRecord } from "./BindingField.tsx";
import { EMPTY_WIFI, encodeWifi, parseWifi } from "../editor/qrContent.ts";
import { WifiQrFields } from "./WifiQrFields.tsx";
import { t as translate, type MessageId } from "../i18n/index.ts";
import { useT } from "../i18n/react.ts";

interface Props {
  /** The label, for placing a Wi-Fi code's caption beside it. */
  doc: LabelDocument;
  element: BarcodeElement;
  unit: DisplayUnit;
  dpi: number;
  /** Variable names available to bind to. */
  variables: readonly string[];
  /** The record the canvas is previewing, if any. */
  preview?: PreviewRecord;
  dispatch: (action: EditorAction) => void;
}

/** QR error correction levels and how much damage each survives. */
const ECC_LEVELS: { value: QrEcc; percent: number }[] = [
  { value: "L", percent: 7 },
  { value: "M", percent: 15 },
  { value: "Q", percent: 25 },
  { value: "H", percent: 30 },
];

export function BarcodeInspector({ doc, element, unit, dpi, variables, preview, dispatch }: Props) {
  const update = (patch: Partial<BarcodeElement>) =>
    dispatch({ type: "update", id: element.id, patch });
  const t = useT();

  // Checked against what will print: the previewed record's value when bound.
  const value = element.binding
    ? boundValue(element.binding, element.value, preview).text
    : element.value;
  const result = layoutBarcode(
    { symbology: element.symbology, value, ecc: element.ecc },
    { widthPx: element.widthPx, heightPx: element.heightPx },
  );

  const qr = element.symbology === "qr";
  /** A QR code holding a network to join, shown as a form rather than raw text. */
  const wifi = qr && !element.binding ? parseWifi(element.value) : null;

  return (
    <div className="inspector">
      <h2>
        {wifi
          ? t("inspector.barcode.wifiTitle")
          : qr
            ? t("inspector.barcode.qrTitle")
            : t("inspector.barcode.title", { name: symbologyName(element) })}
      </h2>

      <label className="field">
        <span>{t("inspector.barcode.symbology")}</span>
        <select
          value={element.symbology}
          onChange={(event) => update({ symbology: event.target.value as Symbology })}
        >
          {SYMBOLOGIES.map((s) => (
            <option key={s} value={s}>
              {SYMBOLOGY_LABELS[s]}
            </option>
          ))}
        </select>
      </label>

      {qr && !element.binding && (
        <label className="field">
          <span>{t("inspector.barcode.content")}</span>
          <select
            value={wifi ? "wifi" : "text"}
            onChange={(event) =>
              update({ value: event.target.value === "wifi" ? encodeWifi(EMPTY_WIFI) : "" })
            }
          >
            <option value="text">{t("inspector.barcode.contentText")}</option>
            <option value="wifi">{t("inspector.barcode.contentWifi")}</option>
          </select>
        </label>
      )}

      <BindingField
        literalEditor={
          wifi && <WifiQrFields doc={doc} element={element} wifi={wifi} dispatch={dispatch} />
        }
        variables={variables}
        preview={preview}
        binding={element.binding}
        onChange={(binding) => update({ binding })}
        valueLabel={t("inspector.barcode.value")}
        value={element.value}
        onValueChange={(value) => update({ value })}
      />

      {element.symbology === "qr" && (
        <label className="field">
          <span>{t("inspector.barcode.ecc")}</span>
          <select
            value={element.ecc}
            onChange={(event) => update({ ecc: event.target.value as QrEcc })}
          >
            {ECC_LEVELS.map((level) => (
              <option key={level.value} value={level.value}>
                {t("inspector.barcode.eccLevel", { level: level.value, percent: level.percent })}
              </option>
            ))}
          </select>
          <small>{t("inspector.barcode.eccHint")}</small>
        </label>
      )}

      {VALUE_HINTS[element.symbology] && (
        <p className="hint">{t(VALUE_HINTS[element.symbology]!)}</p>
      )}

      {!isTwoDimensional(element.symbology) && (
        <label className="field-check">
          <input
            type="checkbox"
            checked={element.showText}
            onChange={(event) => update({ showText: event.target.checked })}
          />
          <span>{t("inspector.barcode.showText")}</span>
        </label>
      )}

      {result.ok ? (
        <p
          className={
            densityWarns(
              result.layout.moduleSizePx,
              gs1MinModuleDots(element.symbology, dpi),
              code128MinModuleDots(element.symbology, dpi),
            )
              ? "warning"
              : "hint"
          }
        >
          {densityHint(
            result.layout.moduleSizePx,
            isSquareSymbology(element.symbology),
            dpi,
            gs1MinModuleDots(element.symbology, dpi),
            code128MinModuleDots(element.symbology, dpi),
          )}
        </p>
      ) : (
        <p className="warning">{t("inspector.barcode.willNotPrint", { reason: result.error })}</p>
      )}

      <GeometryFields element={element} unit={unit} dpi={dpi} dispatch={dispatch} />

      <label className="field">
        <span>{t("inspector.rotation")}</span>
        <input
          type="number"
          step={15}
          value={element.rotation}
          onChange={(event) => update({ rotation: Number(event.target.value) || 0 })}
        />
      </label>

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

/** What the value must look like, for the symbologies with a format to follow. */
const VALUE_HINTS: Partial<Record<Symbology, MessageId>> = {
  ean13: "inspector.barcode.hint.ean13",
  itf14: "inspector.barcode.hint.itf14",
  code39: "inspector.barcode.hint.code39",
  gs1_128: "inspector.barcode.hint.gs1_128",
  datamatrix: "inspector.barcode.hint.datamatrix",
  pdf417: "inspector.barcode.hint.pdf417",
};

/**
 * How scannable the code is, in words. "2 px per module" meant nothing to
 * anyone who does not already know what a module is. `gs1MinDots` is GS1's
 * minimum bar width for a logistics symbol (GS1-128, ITF-14), when it has one;
 * `code128MinDots` the reliable minimum for a plain Code 128.
 */
export function densityHint(
  moduleSizePx: number,
  square: boolean,
  dpi: number,
  gs1MinDots: number | null = null,
  code128MinDots: number | null = null,
): string {
  const shape = square ? "square" : "bar";
  // Dots alone mean different widths at 203 and 300 DPI; the millimetres are
  // what a scanner sees.
  const mm = Number(((moduleSizePx / dpi) * 25.4).toFixed(2));
  const dots = translate("inspector.barcode.dots", { count: moduleSizePx, mm });
  if (moduleSizePx < 2) return translate("inspector.barcode.tooDense", { shape, dots });
  if (gs1MinDots !== null && moduleSizePx < gs1MinDots) {
    return translate("inspector.barcode.belowGs1", {
      dots,
      minMm: GS1_LOGISTICS_MIN_X_MM,
      minDots: gs1MinDots,
      dpi: String(dpi),
    });
  }
  if (code128MinDots !== null && moduleSizePx < code128MinDots) {
    return translate("inspector.barcode.belowCode128", {
      dots,
      minDots: code128MinDots,
      dpi: String(dpi),
    });
  }
  return translate("inspector.barcode.scannable", { dpi: String(dpi), shape, dots });
}

/** Whether densityHint's message is a warning rather than a plain hint. */
export function densityWarns(
  moduleSizePx: number,
  gs1MinDots: number | null = null,
  code128MinDots: number | null = null,
): boolean {
  return (
    moduleSizePx < 2 ||
    (gs1MinDots !== null && moduleSizePx < gs1MinDots) ||
    (code128MinDots !== null && moduleSizePx < code128MinDots)
  );
}
