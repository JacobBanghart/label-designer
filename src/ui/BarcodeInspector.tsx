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

const ECC_LEVELS: { value: QrEcc; label: string }[] = [
  { value: "L", label: "L - 7%" },
  { value: "M", label: "M - 15%" },
  { value: "Q", label: "Q - 25%" },
  { value: "H", label: "H - 30%" },
];

export function BarcodeInspector({ doc, element, unit, dpi, variables, preview, dispatch }: Props) {
  const update = (patch: Partial<BarcodeElement>) =>
    dispatch({ type: "update", id: element.id, patch });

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
      <h2>{wifi ? "Wi-Fi QR code" : qr ? "QR code" : `${symbologyName(element)} barcode`}</h2>

      <label className="field">
        <span>Symbology</span>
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
          <span>Content</span>
          <select
            value={wifi ? "wifi" : "text"}
            onChange={(event) =>
              update({ value: event.target.value === "wifi" ? encodeWifi(EMPTY_WIFI) : "" })
            }
          >
            <option value="text">Text or link</option>
            <option value="wifi">Wi-Fi network</option>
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
        valueLabel="Value"
        value={element.value}
        onValueChange={(value) => update({ value })}
      />

      {element.symbology === "qr" && (
        <label className="field">
          <span>Error correction</span>
          <select
            value={element.ecc}
            onChange={(event) => update({ ecc: event.target.value as QrEcc })}
          >
            {ECC_LEVELS.map((level) => (
              <option key={level.value} value={level.value}>
                {level.label}
              </option>
            ))}
          </select>
          <small>Higher survives more scuffing, but holds less data.</small>
        </label>
      )}

      {VALUE_HINTS[element.symbology] && <p className="hint">{VALUE_HINTS[element.symbology]}</p>}

      {!isTwoDimensional(element.symbology) && (
        <label className="field-check">
          <input
            type="checkbox"
            checked={element.showText}
            onChange={(event) => update({ showText: event.target.checked })}
          />
          <span>Print the value underneath</span>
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
        <p className="warning">Will not print: {result.error}</p>
      )}

      <GeometryFields element={element} unit={unit} dpi={dpi} dispatch={dispatch} />

      <label className="field">
        <span>Rotation</span>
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

/** What the value must look like, for the symbologies with a format to follow. */
const VALUE_HINTS: Partial<Record<Symbology, string>> = {
  ean13: "12 digits for a UPC-A, 13 for an EAN-13, check digit last.",
  itf14: "14 digits, check digit last.",
  code39: "Capitals, digits, spaces and - . $ / + %.",
  gs1_128: "Each Application Identifier in brackets, then its data: (01)09506000134352(10)ABC123.",
  datamatrix: "Any text, including accented Latin letters.",
  pdf417: "Any text, including accented Latin letters; holds hundreds of characters.",
};

/**
 * The narrowest bar, in printer dots, that a plain Code 128 scans reliably
 * from at `dpi`; null for every other symbology.
 *
 * Three dots, or 0.25 mm if that is more (it is not at 203 or 300 DPI). Code
 * 128 tells bars and spaces of one to four modules apart, so a scanner fails
 * once an edge moves by about half a module. A thermal print gains or loses
 * about a dot at each edge; on 2-dot bars that is half a module, right at the
 * point of misreading, and long values reach 2 dots without warning because
 * that is still "scannable" by the general rule. At 3 dots the same error is
 * a third of a module. 0.25 mm (10 mil) is the usual floor for scanning a
 * linear code off a thermal label, so finer printers keep at least that.
 * GS1-128 is held to GS1's stricter minimum instead (gs1MinModuleDots).
 */
export function code128MinModuleDots(symbology: Symbology, dpi: number): number | null {
  if (symbology !== "code128") return null;
  return Math.max(3, Math.ceil((0.25 / 25.4) * dpi - 1e-9));
}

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
  const unit = square ? "square" : "bar";
  // Dots alone mean different widths at 203 and 300 DPI; the millimetres are
  // what a scanner sees.
  const mm = Number(((moduleSizePx / dpi) * 25.4).toFixed(2));
  const dots = `${moduleSizePx} dot${moduleSizePx === 1 ? "" : "s"} (${mm} mm)`;
  if (moduleSizePx < 2) {
    return `Too dense to scan reliably: the thinnest ${unit} is ${dots} wide. Make it wider.`;
  }
  if (gs1MinDots !== null && moduleSizePx < gs1MinDots) {
    return (
      `Below GS1's minimum for logistics labels: the thinnest bar is ${dots} wide; ` +
      `GS1 asks for at least ${GS1_LOGISTICS_MIN_X_MM} mm (${gs1MinDots} dots at ${dpi} DPI). Make it wider.`
    );
  }
  if (code128MinDots !== null && moduleSizePx < code128MinDots) {
    return (
      `Bars too thin to scan reliably: the thinnest bar is ${dots} wide; ` +
      `Code 128 needs at least ${code128MinDots} dots at ${dpi} DPI. ` +
      `Make the box wider or the value shorter.`
    );
  }
  return `Scannable at ${dpi} DPI: the thinnest ${unit} is ${dots} wide.`;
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
