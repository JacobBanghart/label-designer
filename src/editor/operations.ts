/**
 * Pure document operations.
 *
 * Every function returns a NEW document; none mutate. See the immutability rule
 * in src/core/document.ts -- undo/redo depends on it.
 */

import {
  SCHEMA_VERSION,
  isShapeElement,
  type Element,
  type BarcodeElement,
  type LabelDocument,
  type PolylineElement,
  type ShapeElement,
  type TextElement,
} from "../core/document.ts";

import {
  code128MinModuleDots,
  gs1MinModuleDots,
  isSquareSymbology,
  type Symbology,
} from "../core/barcode/index.ts";
import {
  chooseStock,
  documentGeometry,
  documentSheet,
  getLabelSize,
  stockSheet,
  type CustomLabelSize,
  type SizedDocument,
  type LabelSizeId,
  type Orientation,
  type SizeChoice,
} from "../core/label.ts";
import { barcodeModuleSize, fitBarcodeBox } from "./barcodeFit.ts";
import { placeBarcode } from "../core/barcode/placement.ts";
import { LINE_HEIGHT } from "../core/textLayout.ts";
import { DPI } from "../core/units.ts";
import { t } from "../i18n/index.ts";

/** The drawing tools the toolbar offers. */
export type ShapeKind = ShapeElement["kind"];

/** Below this, a drag is treated as a stray click rather than a shape. */
const MIN_DRAG_PX = 4;

let idCounter = 0;

/** Monotonic, collision-free within a session. Not persisted across reloads. */
export function nextId(prefix = "el"): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter.toString(36)}`;
}

export function createDocument(
  sizeId: LabelSizeId = "4x6",
  orientation: Orientation = "portrait",
): LabelDocument {
  return {
    schemaVersion: SCHEMA_VERSION,
    id: nextId("doc"),
    // In the visitor's language; labelLifecycle.isUntitledName knows it.
    name: t("library.untitled"),
    sizeId,
    orientation,
    dpi: DPI,
    elements: [],
  };
}

/** A text element sized and centred sensibly for the given document. */
export function createTextElement(doc: LabelDocument, text = "Text"): TextElement {
  const geometry = documentGeometry(doc);
  // Roughly 60% of the label width, and exactly one line tall: a box twice the
  // height of its text read as a layout mistake, and covered what was below.
  const widthPx = Math.round(geometry.widthPx * 0.6);
  const fontSizePx = defaultFontSize(geometry);
  const heightPx = Math.ceil(fontSizePx * LINE_HEIGHT);

  return {
    id: nextId("text"),
    kind: "text",
    x: Math.round((geometry.widthPx - widthPx) / 2),
    y: Math.round((geometry.heightPx - heightPx) / 2),
    widthPx,
    heightPx,
    rotation: 0,
    text,
    fontSizePx,
    fontFamily: "sans-serif",
    bold: false,
    italic: false,
    align: "left",
    verticalAlign: "top",
    // Wraps within its width and grows downward, so typing a long line (an
    // address) never shows "doesn't fit" on a fresh box.
    autoHeight: true,
  };
}

/**
 * A starting type size that reads well on the label it is made for.
 *
 * Taken from the label's SHORT side, not its height: a wide 2x1 is only 203
 * dots tall, and the old 6%-of-height rule gave it 16 px, 5.7 pt -- too small
 * to read on screen or to survive thermal printing cleanly. This gives about
 * 11 pt on 2x1 and the round stocks and 25 pt on a 4x6.
 */
function defaultFontSize(geometry: { widthPx: number; heightPx: number }): number {
  const short = Math.min(geometry.widthPx, geometry.heightPx);
  return Math.min(72, Math.max(24, Math.round(short * 0.16)));
}

/** Default outline thickness, scaled so it stays visible on a small label. */
function defaultStroke(doc: LabelDocument): number {
  const geometry = documentGeometry(doc);
  // ~0.6% of the short edge, floored at 2px so it survives 1-bit thresholding.
  return Math.max(2, Math.round(Math.min(geometry.widthPx, geometry.heightPx) * 0.006));
}

/** A shape's size when placed with a click or Enter rather than drawn, in inches. */
export const DEFAULT_SHAPE_IN = { width: 1, height: 0.5 } as const;

/** A line or arrow's box height when placed rather than drawn: room to grab it. */
const DEFAULT_LINE_BOX_IN = 0.1;

/**
 * A shape at its default size, centred on the label.
 *
 * Used when a shape is placed with a click or Enter instead of drawn with a
 * drag (WCAG 2.5.7: dragging must not be the only way). The size is physical
 * -- an inch by half an inch, a one-inch line -- so it means the same on every
 * stock, capped at 80% of a label too small for it. Drag-to-draw builds its
 * own geometry from the gesture instead.
 */
export function createShapeElement(doc: LabelDocument, kind: ShapeKind): ShapeElement {
  const geometry = documentGeometry(doc);
  const line = kind === "line" || kind === "arrow" || kind === "freehand";
  const widthPx = Math.round(Math.min(doc.dpi * DEFAULT_SHAPE_IN.width, geometry.widthPx * 0.8));
  const heightPx = Math.round(
    Math.min(
      doc.dpi * (line ? DEFAULT_LINE_BOX_IN : DEFAULT_SHAPE_IN.height),
      geometry.heightPx * 0.8,
    ),
  );
  const x = Math.round((geometry.widthPx - widthPx) / 2);
  const y = Math.round((geometry.heightPx - heightPx) / 2);
  const strokeWidthPx = defaultStroke(doc);
  const base = { id: nextId(kind), x, y, widthPx, heightPx, rotation: 0, strokeWidthPx };

  switch (kind) {
    case "rect":
      return { ...base, kind, filled: false, cornerRadiusPx: 0 };
    case "ellipse":
      return { ...base, kind, filled: false };
    case "line":
    case "arrow":
      return {
        ...base,
        kind,
        // Horizontal, spanning the box, vertically centred.
        points: [0, 0.5, 1, 0.5],
        arrowHeadPx: kind === "arrow" ? Math.max(8, strokeWidthPx * 4) : 0,
      };
    case "freehand":
      return { ...base, kind, points: [], arrowHeadPx: 0 };
  }
}

/**
 * A barcode sized so it actually encodes at the label's DPI.
 *
 * Sized generously on purpose. A barcode is the one element that refuses to
 * render when its box is too small, and dropping in something that shows an
 * error before the user has touched it reads as broken rather than as a
 * constraint.
 */
/** A value each symbology accepts, so a new barcode shows bars, not an error. */
const SAMPLE_VALUES: Partial<Record<Symbology, string>> = {
  ean13: "012345678905",
  itf14: "15400141288763",
  gs1_128: "(01)09506000134352(10)ABC123",
};

export function createBarcodeElement(
  doc: LabelDocument,
  symbology: Symbology = "code128",
): BarcodeElement {
  const geometry = documentGeometry(doc);
  const square = isSquareSymbology(symbology);

  // Sized from the short side as well as the long one, so a QR code fits on a
  // wide 2x1 and a linear barcode is tall enough to scan on any stock.
  const short = Math.min(geometry.widthPx, geometry.heightPx);
  // Across the printable width: a receipt's side bands are not label.
  const acrossPx = geometry.widthPx - 2 * geometry.unprintableXPx;
  const widthPx = square ? Math.round(short * 0.45) : Math.round(acrossPx * 0.8);
  const heightPx = square
    ? widthPx
    : Math.round(Math.min(geometry.heightPx * 0.3, geometry.widthPx * 0.25));
  const x = Math.round((geometry.widthPx - widthPx) / 2);
  const y = Math.round((geometry.heightPx - heightPx) / 2);

  const el: BarcodeElement = {
    id: nextId("barcode"),
    kind: "barcode",
    x,
    y,
    widthPx,
    heightPx,
    rotation: 0,
    symbology,
    value: SAMPLE_VALUES[symbology] ?? "BIN-001",
    ecc: "M",
    showText: true,
  };

  // GS1-128 and ITF-14 go on logistics labels, where GS1 sets a minimum bar
  // width that 80% of a 4" label falls short of (a GS1-128 drew 2-dot, 0.25 mm
  // bars, and on a 2x1 none at all). Widened to that minimum when the label
  // has room across, else as wide as fits; never narrower than the default.
  // Plain Code 128 likewise starts at the narrowest bar it scans reliably
  // from (code128MinModuleDots), where the label has room; where it has not,
  // the inspector's warning says so.
  const gs1Min = gs1MinModuleDots(symbology, doc.dpi);
  const minModule = gs1Min ?? code128MinModuleDots(symbology, doc.dpi);
  const module = barcodeModuleSize(el);
  if (minModule !== null && (module === null || module < minModule)) {
    const widened = fitBarcodeBox(el, minModule, geometry);
    const got = barcodeModuleSize(widened);
    // GS1 takes the widest bars that fit; Code 128 only the full minimum.
    const enough = gs1Min !== null ? got !== null : got === minModule;
    if (enough && widened.widthPx <= acrossPx) {
      return gs1Min === null ? widened : withGs1Height(widened, doc);
    }
  }

  // Then shrunk to the bars it actually draws, about the same centre.
  const fitted = fitBarcodeBox(el);
  return gs1Min === null ? fitted : withGs1Height(fitted, doc);
}

/**
 * GS1's minimum bar height for GS1-128 and ITF-14 on logistics labels: 31.75
 * mm (1.25 in), the minimum symbol height at the minimum X-dimension in the
 * GS1 General Specifications' symbol specification tables (section 5.12.3)
 * for logistic units and trade items in general distribution.
 */
export const GS1_LOGISTICS_MIN_HEIGHT_MM = 31.75;

/**
 * A new GS1-128 or ITF-14 box made tall enough for GS1's minimum bar height,
 * not counting the caption under the bars (which eats into the box, see
 * placeBarcode), about the same centre. Capped at the label's printable
 * height: on a shorter label it takes the tallest box that fits, and the
 * inspector's warnings speak for the rest. Only ever grows the box.
 */
function withGs1Height(el: BarcodeElement, doc: LabelDocument): BarcodeElement {
  const geometry = documentGeometry(doc);
  const maxPx = geometry.heightPx - 2 * geometry.unprintableYPx;
  const barsPx = Math.ceil((GS1_LOGISTICS_MIN_HEIGHT_MM / 25.4) * doc.dpi - 1e-9);
  let heightPx = Math.min(barsPx, maxPx);
  // The caption's height depends on the box's, so grow until the bars clear
  // the minimum; it settles in a step or two.
  for (let i = 0; i < 8 && heightPx < maxPx; i++) {
    const placed = placeBarcode({ ...el, heightPx });
    if (!placed.ok || placed.placement.barHeight >= barsPx) break;
    heightPx = Math.min(maxPx, heightPx + (barsPx - placed.placement.barHeight));
  }
  if (heightPx <= el.heightPx) return el;
  const top = geometry.unprintableYPx;
  const y = Math.round(el.y + (el.heightPx - heightPx) / 2);
  return { ...el, heightPx, y: Math.min(Math.max(y, top), top + maxPx - heightPx) };
}

/**
 * Build a polyline element from a drag gesture in label coordinates.
 *
 * The bounding box comes from the points' extent, and the points are then
 * normalised into it. A perfectly straight horizontal or vertical stroke yields
 * a zero-height or zero-width box, which is legal -- callers must not divide by
 * a dimension without guarding.
 */
export function polylineFromPoints(
  doc: LabelDocument,
  kind: "line" | "arrow" | "freehand",
  absolutePoints: readonly number[],
): PolylineElement | null {
  if (absolutePoints.length < 4) return null;

  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i < absolutePoints.length - 1; i += 2) {
    xs.push(absolutePoints[i]!);
    ys.push(absolutePoints[i + 1]!);
  }

  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const widthPx = Math.round(maxX - minX);
  const heightPx = Math.round(maxY - minY);
  if (widthPx < MIN_DRAG_PX && heightPx < MIN_DRAG_PX) return null;

  const normalised: number[] = [];
  for (let i = 0; i < xs.length; i++) {
    normalised.push(widthPx === 0 ? 0.5 : (xs[i]! - minX) / (maxX - minX));
    normalised.push(heightPx === 0 ? 0.5 : (ys[i]! - minY) / (maxY - minY));
  }

  const strokeWidthPx = defaultStroke(doc);
  return {
    id: nextId(kind),
    kind,
    x: Math.round(minX),
    y: Math.round(minY),
    widthPx,
    heightPx,
    rotation: 0,
    strokeWidthPx,
    points: normalised,
    arrowHeadPx: kind === "arrow" ? Math.max(8, strokeWidthPx * 4) : 0,
  };
}

/**
 * Build a rect or ellipse from a two-point drag in label coordinates.
 *
 * Returns null for a gesture too small to be a deliberate shape -- a stray
 * click should not leave an invisible speck on the label.
 */
export function boxElementFromDrag(
  doc: LabelDocument,
  kind: "rect" | "ellipse",
  points: readonly number[],
): ShapeElement | null {
  if (points.length < 4) return null;
  const [x1, y1, x2, y2] = points as [number, number, number, number];

  const widthPx = Math.round(Math.abs(x2 - x1));
  const heightPx = Math.round(Math.abs(y2 - y1));
  if (widthPx < MIN_DRAG_PX && heightPx < MIN_DRAG_PX) return null;

  const base = {
    id: nextId(kind),
    x: Math.round(Math.min(x1, x2)),
    y: Math.round(Math.min(y1, y2)),
    widthPx,
    heightPx,
    rotation: 0,
    strokeWidthPx: defaultStroke(doc),
  };

  return kind === "rect"
    ? { ...base, kind, filled: false, cornerRadiusPx: 0 }
    : { ...base, kind, filled: false };
}

export function addElement(doc: LabelDocument, element: Element): LabelDocument {
  return { ...doc, elements: [...doc.elements, element] };
}

export function updateElement(
  doc: LabelDocument,
  id: string,
  patch: Partial<Element>,
): LabelDocument {
  return {
    ...doc,
    elements: doc.elements.map((el) => (el.id === id ? ({ ...el, ...patch } as Element) : el)),
  };
}

export function removeElement(doc: LabelDocument, id: string): LabelDocument {
  return { ...doc, elements: doc.elements.filter((el) => el.id !== id) };
}

/** Move an element one step forward or backward in paint order. */
export function reorderElement(
  doc: LabelDocument,
  id: string,
  direction: "forward" | "backward",
): LabelDocument {
  const index = doc.elements.findIndex((el) => el.id === id);
  if (index === -1) return doc;
  const target = direction === "forward" ? index + 1 : index - 1;
  if (target < 0 || target >= doc.elements.length) return doc;

  const elements = [...doc.elements];
  const [moved] = elements.splice(index, 1);
  elements.splice(target, 0, moved!);
  return { ...doc, elements };
}

/**
 * Change label size, scaling the design uniformly to fit and centring it.
 *
 * Without rescaling, switching a 4x6 design to 2x1 would leave every element
 * off-canvas. See scaleElementsToFit for how.
 */
export function setLabelSize(doc: LabelDocument, size: LabelSizeId | SizeChoice): LabelDocument {
  // A sheet's labels sit on the page one way only (supportsOrientation), so
  // choosing one turns a wide label back upright rather than leaving it stuck.
  const orientation =
    typeof size === "string" && stockSheet(getLabelSize(size)) ? "portrait" : doc.orientation;
  const choice = typeof size === "string" ? { sizeId: size, orientation } : size;
  const resized = withSize(doc, choice);
  if (
    choice.sizeId === doc.sizeId &&
    choice.orientation === doc.orientation &&
    JSON.stringify(resized.customSize) === JSON.stringify(doc.customSize)
  ) {
    return doc;
  }
  const from = documentGeometry(doc);
  const to = documentGeometry(resized);
  const scaled = { ...resized, elements: scaleElementsToFit(doc.elements, from, to) };
  // Sheet stock prints on an office printer, so it leaves the thermal
  // printer's resolution behind in the same step (see documentDpi).
  return documentSheet(scaled) ? setDocumentDpi(scaled, SHEET_DPI) : scaled;
}

interface Extent {
  widthPx: number;
  heightPx: number;
}

/**
 * Elements laid out on a label of size `from`, scaled to fit one of size `to`.
 *
 * The scale is the SAME on both axes -- the largest that fits the old label
 * inside the new one -- because stretching each axis by its own ratio turned
 * circles into ovals, squashed logos, and shrank text boxes more than their
 * type, so names that fitted were suddenly cut off. The room left over on the
 * other axis is shared equally either side, centring the design. Works in
 * device pixels only, so a change of DPI is just another scale.
 */
export function scaleElementsToFit(
  elements: readonly Element[],
  from: Extent,
  to: Extent,
): Element[] {
  const scale = Math.min(to.widthPx / from.widthPx, to.heightPx / from.heightPx);
  const offsetX = (to.widthPx - from.widthPx * scale) / 2;
  const offsetY = (to.heightPx - from.heightPx * scale) / 2;

  return elements.map((el) => {
    const scaled = {
      ...el,
      x: Math.round(el.x * scale + offsetX),
      y: Math.round(el.y * scale + offsetY),
      widthPx: Math.round(el.widthPx * scale),
      heightPx: Math.round(el.heightPx * scale),
    };
    // Font size and stroke width are thicknesses, not extents. Floor them so
    // they survive 1-bit thresholding after a big downscale.
    if (el.kind === "text") {
      return { ...scaled, fontSizePx: Math.max(8, Math.round(el.fontSizePx * scale)) };
    }
    if (isShapeElement(el)) {
      // A visible stroke never rounds away to nothing; no stroke stays none.
      const strokeWidthPx =
        el.strokeWidthPx > 0 ? Math.max(1, Math.round(el.strokeWidthPx * scale)) : 0;
      const stroke = { strokeWidthPx };
      // Corner radii and arrowheads are lengths on the shape: they scale too.
      if (el.kind === "rect") {
        return { ...scaled, ...stroke, cornerRadiusPx: Math.round(el.cornerRadiusPx * scale) };
      }
      if (el.kind === "arrow" || el.kind === "line" || el.kind === "freehand") {
        return { ...scaled, ...stroke, arrowHeadPx: Math.round(el.arrowHeadPx * scale) };
      }
      return { ...scaled, ...stroke };
    }
    return scaled;
  });
}

/**
 * Resize to stock the user measured, given as it appears on screen.
 *
 * A size that is really a preset becomes that preset (see chooseStock), so
 * the Size menu shows its name instead of a second, anonymous copy.
 */
export function setCustomLabelSize(doc: LabelDocument, onScreen: CustomLabelSize): LabelDocument {
  return setLabelSize(doc, chooseStock(onScreen, doc.orientation));
}

/** The document with its size fields replaced, and no stale customSize left on a preset. */
function withSize(doc: LabelDocument, choice: SizeChoice): LabelDocument {
  const { customSize: _old, ...rest } = doc;
  const next = { ...rest, sizeId: choice.sizeId, orientation: choice.orientation };
  return choice.customSize ? { ...next, customSize: choice.customSize } : next;
}

/**
 * A blank document for the same stock, orientation and DPI as `doc`.
 *
 * "New label" and the diagnostics labels start from what is loaded in the
 * printer, which createDocument() cannot express for a custom size.
 */
export function createBlankLike(
  doc: Pick<LabelDocument, "sizeId" | "customSize" | "orientation" | "dpi">,
): LabelDocument {
  const blank = { ...createDocument(), orientation: doc.orientation, dpi: doc.dpi };
  return doc.customSize
    ? { ...blank, sizeId: doc.sizeId, customSize: doc.customSize }
    : { ...blank, sizeId: doc.sizeId };
}

/**
 * The resolution sheet stock is laid out at.
 *
 * Sheets (Avery Letter and A4) always print through the browser's print
 * dialog on a laser or inkjet printer, never on the thermal printer, so the
 * thermal printer's 203 DPI would only throw away detail: 300 DPI is the
 * finer of SUPPORTED_DPIS and what office printers resolve at the least.
 */
export const SHEET_DPI = 300;

/**
 * The DPI a document belongs at, given the thermal printer's: SHEET_DPI for
 * sheet stock, which never goes near that printer, and the printer's own
 * resolution for everything else -- so going back from a sheet to a roll
 * returns the label to the printer's dots, as every roll label always is.
 */
export function documentDpi(doc: SizedDocument, printerDpi: number): number {
  return documentSheet(doc) ? SHEET_DPI : printerDpi;
}

/**
 * Retarget the document at a printer of another resolution.
 *
 * Every pixel value is a count of printer dots, so a 203 DPI design printed
 * as-is on a 300 DPI printer comes out two-thirds the size. This converts the
 * geometry ONCE, keeping physical size: positions, boxes, font sizes and
 * strokes scale by the ratio and round to whole dots. It is a deliberate
 * one-time resample of coordinates -- the output is still rendered fresh at
 * the new DPI, never scaled. Images keep their source and are re-rendered into
 * the new box; barcodes re-lay-out to whole dots per module.
 */
export function setDocumentDpi(doc: LabelDocument, dpi: number): LabelDocument {
  if (dpi === doc.dpi) return doc;
  const ratio = dpi / doc.dpi;
  const px = (value: number) => Math.round(value * ratio);
  /** Thicknesses: never let a visible stroke round away to nothing. */
  const thickness = (value: number) => (value > 0 ? Math.max(1, px(value)) : 0);

  return {
    ...doc,
    dpi,
    elements: doc.elements.map((el): Element => {
      const base = {
        ...el,
        x: px(el.x),
        y: px(el.y),
        widthPx: px(el.widthPx),
        heightPx: px(el.heightPx),
      };
      switch (base.kind) {
        case "text":
          return { ...base, fontSizePx: Math.max(1, px(base.fontSizePx)) };
        case "rect":
          return {
            ...base,
            strokeWidthPx: thickness(base.strokeWidthPx),
            cornerRadiusPx: px(base.cornerRadiusPx),
          };
        case "ellipse":
          return { ...base, strokeWidthPx: thickness(base.strokeWidthPx) };
        case "line":
        case "arrow":
        case "freehand":
          return {
            ...base,
            strokeWidthPx: thickness(base.strokeWidthPx),
            arrowHeadPx: px(base.arrowHeadPx),
          };
        case "image":
        case "barcode":
          return base;
      }
    }),
  };
}

/**
 * Rotate the canvas between portrait and landscape.
 *
 * Elements rotate with the canvas rather than staying put: a design rotated 90
 * degrees should look like the same design turned sideways, not a scrambled
 * one. An element at (x, y) in a WxH label maps to (H - y - h, x) in the
 * rotated H x W label, and gains 90 degrees of its own rotation.
 */
export function setOrientation(doc: LabelDocument, orientation: Orientation): LabelDocument {
  if (orientation === doc.orientation) return doc;
  const from = documentGeometry(doc);

  /*
   * Rotate each element's CENTRE about the label, and add a quarter turn to its
   * own rotation. Do NOT also swap widthPx/heightPx.
   *
   * Rotation is applied about the element's centre, so bumping it by 90 degrees
   * already transposes the visual footprint. Swapping the stored box as well
   * cancels that out, leaving the footprint unchanged -- which was the old bug.
   *
   * Direction matters too. Going one way must be the inverse of going the other,
   * or toggling orientation twice lands on a 180-degree rotation instead of
   * where it started, and repeated toggles walk elements off the label. That was
   * the other half of the bug.
   */
  const toLandscape = orientation === "landscape";

  return {
    ...doc,
    orientation,
    elements: doc.elements.map((el) => {
      const centreX = el.x + el.widthPx / 2;
      const centreY = el.y + el.heightPx / 2;

      // Clockwise into landscape, anticlockwise back into portrait.
      const nextCentreX = toLandscape ? from.heightPx - centreY : centreY;
      const nextCentreY = toLandscape ? centreX : from.widthPx - centreX;
      const nextRotation = (((el.rotation + (toLandscape ? 90 : -90)) % 360) + 360) % 360;

      return {
        ...el,
        x: Math.round(nextCentreX - el.widthPx / 2),
        y: Math.round(nextCentreY - el.heightPx / 2),
        rotation: nextRotation,
      };
    }),
  };
}

export function renameDocument(doc: LabelDocument, name: string): LabelDocument {
  return { ...doc, name };
}
