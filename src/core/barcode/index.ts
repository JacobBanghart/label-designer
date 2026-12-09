/**
 * Barcode encoding and layout, shared by the editor and the rasterizer.
 *
 * THIS MODULE IS THE SINGLE SOURCE OF TRUTH for what a barcode looks like.
 * The editor draws Konva rectangles from `layoutBarcode`, and the rasterizer
 * draws 2D-context rectangles from the same call. That is deliberate: this
 * project has produced three WYSIWYG divergences by implementing the same
 * visual twice, and a barcode that differs between screen and print is not a
 * cosmetic bug -- it scans as the wrong value or not at all.
 *
 * Everything below counts MODULES. A module becomes a whole number of device
 * pixels at layout time and never a fraction, because the render pipeline ends
 * in a 1-bit threshold: a 2.4px bar is antialiased and then thresholded to
 * either 2px or 3px depending on where it happens to land, and a scanner reads
 * the resulting inconsistent bar widths as garbage.
 */

import { t } from "../../i18n/index.ts";
import { canEncodeCode128, encodeCode128, encodeCode128Gs1 } from "./code128.ts";
import { checkCode39, encodeCode39 } from "./code39.ts";
import { checkDataMatrix, encodeDataMatrix } from "./datamatrix.ts";
import { checkEan13, encodeEan13 } from "./ean13.ts";
import { hasPredefinedLength, parseGs1 } from "./gs1.ts";
import { checkItf14, encodeItf14 } from "./itf14.ts";
import { checkPdf417, encodePdf417 } from "./pdf417.ts";
import { encodeQr, fitVersion, MAX_VERSION, type QrEcc } from "./qr.ts";

export type { QrEcc } from "./qr.ts";
export { checkEan13, ean13CheckDigit } from "./ean13.ts";
export { gs1CheckDigit } from "./gs1.ts";

export type Symbology =
  | "code128"
  | "ean13"
  | "qr"
  | "code39"
  | "itf14"
  | "gs1_128"
  | "datamatrix"
  | "pdf417";

export const SYMBOLOGIES: readonly Symbology[] = [
  "code128",
  "ean13",
  "qr",
  "code39",
  "itf14",
  "gs1_128",
  "datamatrix",
  "pdf417",
];

export const SYMBOLOGY_LABELS: Record<Symbology, string> = {
  code128: "Code 128",
  ean13: "EAN-13 / UPC-A",
  qr: "QR",
  code39: "Code 39",
  itf14: "ITF-14",
  gs1_128: "GS1-128",
  datamatrix: "Data Matrix",
  pdf417: "PDF417",
};

/**
 * Two-dimensional symbologies: no caption underneath, and each module or row
 * carries its own height rather than every bar spanning the box.
 */
export function isTwoDimensional(symbology: Symbology): boolean {
  return symbology === "qr" || symbology === "datamatrix" || symbology === "pdf417";
}

/** Symbologies drawn square: their box keeps a 1:1 aspect. */
export function isSquareSymbology(symbology: Symbology): boolean {
  return symbology === "qr" || symbology === "datamatrix";
}

/**
 * GS1's minimum X-dimension (narrowest bar) for GS1-128 and ITF-14, the
 * logistics symbols, in millimetres: 0.495 mm (0.0195 in). That is the
 * minimum in the GS1 General Specifications' symbol specification tables
 * (section 5.12.3) for trade items scanned in general distribution and for
 * logistic units such as the GS1 logistic label; a smaller X is allowed only
 * when the item is physically too small for it.
 */
export const GS1_LOGISTICS_MIN_X_MM = 0.495;

/**
 * GS1's minimum narrowest bar in whole printer dots at `dpi` (4 at 203 DPI, 6
 * at 300), for the symbologies it sets one for on logistics labels; null for
 * the rest. Here in core because both the editor's default box and the
 * inspector's density warning need the same figure.
 */
export function gs1MinModuleDots(symbology: Symbology, dpi: number): number | null {
  if (symbology !== "gs1_128" && symbology !== "itf14") return null;
  return Math.ceil((GS1_LOGISTICS_MIN_X_MM / 25.4) * dpi - 1e-9);
}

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
 * Here in core beside it for the same reason: the editor's default box and
 * the inspector's warning need the same figure.
 */
export function code128MinModuleDots(symbology: Symbology, dpi: number): number | null {
  if (symbology !== "code128") return null;
  return Math.max(3, Math.ceil((0.25 / 25.4) * dpi - 1e-9));
}

/**
 * Quiet zone in modules. Not decoration -- a scanner uses it to find the edge
 * of the symbol, and a barcode butted against artwork frequently will not read.
 * Data Matrix needs one module; two survive a neighbour's dot gain.
 */
const QUIET: Record<Symbology, number> = {
  code128: 10,
  ean13: 9,
  qr: 4,
  code39: 10,
  itf14: 10,
  gs1_128: 10,
  datamatrix: 2,
  pdf417: 2,
};

/** PDF417 rows are at least this many modules tall, the standard's minimum. */
const PDF417_ROW_MODULES = 3;

export interface BarcodeSpec {
  symbology: Symbology;
  value: string;
  /** QR only. Higher levels survive more damage at the cost of capacity. */
  ecc: QrEcc;
}

/* --------------------------------------------------------------------------
 * Validation
 * -------------------------------------------------------------------------- */

/**
 * Why `value` cannot be encoded, or null if it can.
 *
 * Kept separate from encoding so a whole dataset can be checked before anything
 * is printed. Catching a bad value in row 57 after 56 labels have already come
 * off the roll is the failure this exists to prevent.
 */
export function validateBarcode(spec: BarcodeSpec): string | null {
  const value = spec.value;
  if (value.length === 0) return t("inspector.barcode.error.noValue");

  switch (spec.symbology) {
    case "code128":
      return canEncodeCode128(value) ? null : t("inspector.barcode.error.code128Ascii");
    case "ean13": {
      const check = checkEan13(value);
      return check.ok ? null : (check.error ?? t("inspector.barcode.error.ean13Invalid"));
    }
    case "qr": {
      const bytes = new TextEncoder().encode(value).length;
      return fitVersion(bytes, spec.ecc) === null
        ? t("inspector.barcode.error.qrTooLong", {
            version: String(MAX_VERSION),
            ecc: spec.ecc,
            bytes: String(bytes),
          })
        : null;
    }
    case "code39":
      return checkCode39(value);
    case "itf14":
      return checkItf14(value).error ?? null;
    case "gs1_128": {
      const parsed = parseGs1(value);
      if (!parsed.ok) return parsed.error;
      return gs1Fields(parsed.fields).length > 48
        ? t("inspector.barcode.error.gs1TooLong", { max: "48" })
        : null;
    }
    case "datamatrix":
      return checkDataMatrix(value);
    case "pdf417":
      return checkPdf417(value);
  }
}

/** The element string without brackets, as its length counts against the limit. */
function gs1Fields(fields: readonly { ai: string; data: string }[]): string {
  return fields.map((f) => f.ai + f.data).join("");
}

function encodeGs1_128(value: string): boolean[] {
  const parsed = parseGs1(value);
  if (!parsed.ok) throw new Error(parsed.error);
  const { fields } = parsed;
  return encodeCode128Gs1(
    fields.map((f) => f.ai + f.data),
    fields.map((f, i) => i < fields.length - 1 && !hasPredefinedLength(f.ai)),
  );
}

/* --------------------------------------------------------------------------
 * Encoding
 * -------------------------------------------------------------------------- */

export interface LinearSymbol {
  kind: "linear";
  modules: readonly boolean[];
}

export interface MatrixSymbol {
  kind: "matrix";
  modules: readonly (readonly boolean[])[];
  size: number;
}

/** Rows of bars, each row many modules tall: PDF417. */
export interface StackedSymbol {
  kind: "stacked";
  rows: readonly (readonly boolean[])[];
  /** Modules across every row. */
  width: number;
}

export type Symbol_ = LinearSymbol | MatrixSymbol | StackedSymbol;

export function encodeBarcode(spec: BarcodeSpec): Symbol_ {
  switch (spec.symbology) {
    case "code128":
      return { kind: "linear", modules: encodeCode128(spec.value) };
    case "ean13":
      return { kind: "linear", modules: encodeEan13(spec.value) };
    case "qr": {
      const qr = encodeQr(spec.value, spec.ecc);
      return { kind: "matrix", modules: qr.modules, size: qr.size };
    }
    case "code39":
      return { kind: "linear", modules: encodeCode39(spec.value) };
    case "itf14":
      return { kind: "linear", modules: encodeItf14(spec.value) };
    case "gs1_128":
      return { kind: "linear", modules: encodeGs1_128(spec.value) };
    case "datamatrix": {
      const dm = encodeDataMatrix(spec.value);
      return { kind: "matrix", modules: dm.modules, size: dm.size };
    }
    case "pdf417": {
      const pdf = encodePdf417(spec.value);
      return { kind: "stacked", rows: pdf.rows, width: pdf.width };
    }
  }
}

/* --------------------------------------------------------------------------
 * Layout
 * -------------------------------------------------------------------------- */

/** A rectangle to fill, in device pixels relative to the element's box. */
export interface Bar {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface BarcodeLayout {
  bars: readonly Bar[];
  /** Whole device pixels per module. Always an integer, never below 1. */
  moduleSizePx: number;
  /** Actual drawn extent, which is the element box rounded down to modules. */
  widthPx: number;
  heightPx: number;
  /**
   * Offset that centres the drawn symbol inside the element box, in WHOLE
   * pixels: a half-pixel centring offset put every bar edge between two dots,
   * and thresholding then printed some bars a module too wide.
   */
  offsetX: number;
  offsetY: number;
}

export type LayoutResult = { ok: true; layout: BarcodeLayout } | { ok: false; error: string };

export interface LayoutBox {
  widthPx: number;
  heightPx: number;
}

/**
 * Lay a barcode out inside `box`.
 *
 * Fails rather than shrinking when a module would be under one device pixel.
 * Every other element in this app degrades gracefully when it does not fit; a
 * barcode must not, because the degraded form is indistinguishable from a good
 * one until someone tries to scan it.
 */
export function layoutBarcode(spec: BarcodeSpec, box: LayoutBox): LayoutResult {
  const invalid = validateBarcode(spec);
  if (invalid) return { ok: false, error: invalid };

  let symbol: Symbol_;
  try {
    symbol = encodeBarcode(spec);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }

  const quiet = QUIET[spec.symbology];

  if (symbol.kind === "stacked") return layoutStacked(symbol, quiet, box);

  if (symbol.kind === "matrix") {
    const total = symbol.size + quiet * 2;
    // Square: a QR stretched to a non-square box no longer decodes.
    const moduleSizePx = Math.floor(Math.min(box.widthPx, box.heightPx) / total);
    if (moduleSizePx < 1) {
      return {
        ok: false,
        error: t("inspector.barcode.error.boxTooSmall2d", {
          needW: String(total),
          needH: String(total),
          boxW: String(Math.floor(box.widthPx)),
          boxH: String(Math.floor(box.heightPx)),
        }),
      };
    }

    const bars: Bar[] = [];
    for (let r = 0; r < symbol.size; r++) {
      // Merge horizontal runs: far fewer rectangles, and no seams between
      // adjacent modules once the renderer antialiases.
      let c = 0;
      while (c < symbol.size) {
        if (!symbol.modules[r]![c]) {
          c++;
          continue;
        }
        let end = c;
        while (end < symbol.size && symbol.modules[r]![end]) end++;
        bars.push({
          x: (quiet + c) * moduleSizePx,
          y: (quiet + r) * moduleSizePx,
          w: (end - c) * moduleSizePx,
          h: moduleSizePx,
        });
        c = end;
      }
    }

    const side = total * moduleSizePx;
    return {
      ok: true,
      layout: {
        bars,
        moduleSizePx,
        widthPx: side,
        heightPx: side,
        offsetX: Math.floor((box.widthPx - side) / 2),
        offsetY: Math.floor((box.heightPx - side) / 2),
      },
    };
  }

  const total = symbol.modules.length + quiet * 2;
  const moduleSizePx = Math.floor(box.widthPx / total);
  if (moduleSizePx < 1) {
    return {
      ok: false,
      error: t("inspector.barcode.error.boxTooNarrow", {
        need: String(total),
        box: String(Math.floor(box.widthPx)),
      }),
    };
  }

  const height = Math.max(1, Math.floor(box.heightPx));
  const bars: Bar[] = [];
  let i = 0;
  while (i < symbol.modules.length) {
    if (!symbol.modules[i]) {
      i++;
      continue;
    }
    let end = i;
    while (end < symbol.modules.length && symbol.modules[end]) end++;
    bars.push({
      x: (quiet + i) * moduleSizePx,
      y: 0,
      w: (end - i) * moduleSizePx,
      h: height,
    });
    i = end;
  }

  const width = total * moduleSizePx;
  return {
    ok: true,
    layout: {
      bars,
      moduleSizePx,
      widthPx: width,
      heightPx: height,
      offsetX: Math.floor((box.widthPx - width) / 2),
      offsetY: 0,
    },
  };
}

/**
 * A stacked symbol: modules a whole number of dots wide, rows a whole number
 * of dots tall and at least three modules, the quiet zone on all four sides.
 * The module width comes from the box's width, capped so the minimum row
 * height still fits its height; any spare height goes into taller rows, which
 * a scanner tolerates far better than thinner bars.
 */
function layoutStacked(symbol: StackedSymbol, quiet: number, box: LayoutBox): LayoutResult {
  const rows = symbol.rows.length;
  const across = symbol.width + quiet * 2;
  const tall = rows * PDF417_ROW_MODULES + quiet * 2;
  const moduleSizePx = Math.min(Math.floor(box.widthPx / across), Math.floor(box.heightPx / tall));
  if (moduleSizePx < 1) {
    return {
      ok: false,
      error: t("inspector.barcode.error.boxTooSmall2d", {
        needW: String(across),
        needH: String(tall),
        boxW: String(Math.floor(box.widthPx)),
        boxH: String(Math.floor(box.heightPx)),
      }),
    };
  }
  const margin = quiet * moduleSizePx;
  const rowHeight = Math.floor((Math.floor(box.heightPx) - 2 * margin) / rows);

  const bars: Bar[] = [];
  symbol.rows.forEach((row, r) => {
    let i = 0;
    while (i < row.length) {
      if (!row[i]) {
        i++;
        continue;
      }
      let end = i;
      while (end < row.length && row[end]) end++;
      bars.push({
        x: margin + i * moduleSizePx,
        y: margin + r * rowHeight,
        w: (end - i) * moduleSizePx,
        h: rowHeight,
      });
      i = end;
    }
  });

  const width = across * moduleSizePx;
  const height = rows * rowHeight + 2 * margin;
  return {
    ok: true,
    layout: {
      bars,
      moduleSizePx,
      widthPx: width,
      heightPx: height,
      offsetX: Math.floor((box.widthPx - width) / 2),
      offsetY: Math.floor((box.heightPx - height) / 2),
    },
  };
}
