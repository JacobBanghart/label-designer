/**
 * Built-in starting points, offered on a blank label.
 *
 * Plain LabelDocuments built from literals: nothing here is special to the
 * editor, so a template is exactly as editable, exportable and printable as a
 * design made by hand. Every barcode is sized so it encodes at 203 DPI, and
 * every element sits inside its label -- a test holds both, because a template
 * that opens with an error or a clipping warning would teach the wrong lesson.
 */

import { t } from "../i18n/index.ts";
import {
  SCHEMA_VERSION,
  isBarcodeElement,
  type Element,
  type LabelDocument,
} from "../core/document.ts";
import type { LabelSizeId, Orientation } from "../core/label.ts";
import { DPI } from "../core/units.ts";
import { nextId, setDocumentDpi } from "./operations.ts";
import { fitBarcodeBox } from "./barcodeFit.ts";
import type { ProductList } from "./productList.ts";

export interface LabelTemplate {
  id: string;
  name: string;
  /** One line for the picker. */
  description: string;
  /** Merge variables the template binds to; offered in the Data tab. */
  variables: readonly string[];
  build: () => LabelDocument;
}

/** An element without its id; ids are minted fresh each time a template is built. */
type Draft = Element extends unknown ? DistributiveOmit<Element, "id"> : never;
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

function doc(
  name: string,
  sizeId: LabelSizeId,
  orientation: Orientation,
  drafts: readonly Draft[],
): LabelDocument {
  return {
    schemaVersion: SCHEMA_VERSION,
    id: nextId("doc"),
    name,
    sizeId,
    orientation,
    dpi: DPI,
    // Barcodes settle on the bars they draw (barcodeFit.ts), as one added by hand does.
    elements: drafts.map((draft) => {
      const el = { ...draft, id: nextId(draft.kind) } as Element;
      return isBarcodeElement(el) ? fitBarcodeBox(el) : el;
    }),
  };
}

const text = {
  kind: "text",
  rotation: 0,
  fontFamily: "sans-serif",
  bold: false,
  italic: false,
  align: "left",
  verticalAlign: "top",
} as const;

const rule = (x: number, y: number, widthPx: number, strokeWidthPx: number): Draft => ({
  kind: "line",
  x,
  y,
  widthPx,
  heightPx: 0,
  rotation: 0,
  strokeWidthPx,
  points: [0, 0.5, 1, 0.5],
  arrowHeadPx: 0,
});

/** 4x6 portrait: 812 x 1218 px. */
function shippingLabel(): LabelDocument {
  return doc(t("library.template.shipping.name"), "4x6", "portrait", [
    {
      ...text,
      x: 40,
      y: 40,
      widthPx: 560,
      heightPx: 150,
      fontSizePx: 30,
      text: "FROM\nYour Shop\n123 Example Street\nSpringfield, ST 00000",
    },
    rule(40, 215, 732, 4),
    {
      ...text,
      x: 40,
      y: 240,
      widthPx: 300,
      heightPx: 40,
      fontSizePx: 30,
      bold: true,
      text: "SHIP TO",
    },
    {
      ...text,
      x: 40,
      y: 290,
      widthPx: 732,
      heightPx: 240,
      fontSizePx: 48,
      text: "Recipient Name\n456 Sample Avenue\nApt 7\nRiverside, ST 00000",
    },
    rule(40, 555, 732, 4),
    {
      kind: "barcode",
      x: 66,
      y: 590,
      widthPx: 680,
      heightPx: 230,
      rotation: 0,
      symbology: "code128",
      value: "ORDER-1001",
      ecc: "M",
      showText: true,
    },
    // The "Thank you" area: a framed note for the customer.
    {
      kind: "rect",
      x: 40,
      y: 870,
      widthPx: 732,
      heightPx: 300,
      rotation: 0,
      strokeWidthPx: 4,
      filled: false,
      cornerRadiusPx: 24,
    },
    {
      ...text,
      x: 70,
      y: 905,
      widthPx: 672,
      heightPx: 140,
      fontSizePx: 56,
      bold: true,
      align: "center",
      verticalAlign: "middle",
      text: "Thank you for\nyour order!",
    },
    {
      ...text,
      x: 70,
      y: 1060,
      widthPx: 672,
      heightPx: 80,
      fontSizePx: 30,
      align: "center",
      text: "We hope you love it. Questions?\nJust reply to your order email.",
    },
  ]);
}

/** 2x1: 406 x 203 px. */
function productLabel(): LabelDocument {
  return doc(t("library.template.product.name"), "2x1", "portrait", [
    {
      ...text,
      x: 12,
      y: 10,
      widthPx: 250,
      heightPx: 64,
      fontSizePx: 26,
      bold: true,
      text: "Product name\nSize / variant",
    },
    {
      ...text,
      x: 262,
      y: 10,
      widthPx: 132,
      heightPx: 50,
      fontSizePx: 40,
      bold: true,
      align: "right",
      text: "$9.99",
    },
    {
      kind: "barcode",
      x: 12,
      y: 80,
      widthPx: 382,
      heightPx: 115,
      rotation: 0,
      symbology: "ean13",
      value: "012345678905",
      ecc: "M",
      showText: true,
    },
  ]);
}

/**
 * The product label for an imported product list (productList.ts), with its
 * columns in place of the sample text. Not in TEMPLATES: it needs the list.
 */
export function productListTemplate(list: ProductList): LabelTemplate {
  const { name, variant, price, code, symbology } = list;
  const first = list.dataset.records[0]!;
  const value = (column: string) => first[column] || column;
  const bound = { ...text, shrinkToFit: true };
  const drafts: Draft[] = [
    {
      ...bound,
      x: 12,
      y: 10,
      widthPx: price ? 262 : 382,
      heightPx: variant ? 38 : code ? 64 : 180,
      fontSizePx: 28,
      bold: true,
      text: value(name),
      binding: name,
    },
  ];
  if (variant) {
    drafts.push({
      ...bound,
      x: 12,
      y: 48,
      widthPx: price ? 262 : 382,
      heightPx: 28,
      fontSizePx: 22,
      text: value(variant),
      binding: variant,
    });
  }
  if (price) {
    drafts.push({
      ...bound,
      x: 282,
      y: 10,
      widthPx: 112,
      heightPx: 50,
      fontSizePx: 40,
      bold: true,
      align: "right",
      text: value(price),
      binding: price,
    });
  }
  if (code) {
    drafts.push({
      kind: "barcode",
      x: 12,
      y: 84,
      widthPx: 382,
      heightPx: 111,
      rotation: 0,
      symbology,
      value: list.dataset.records.find((row) => row[code])?.[code] ?? "",
      ecc: "M",
      showText: true,
      binding: code,
    });
  }
  return named("product", {
    variables: [name, variant, price, code].filter((column) => column !== null),
    build: () => doc(t("library.template.product.name"), "2x1", "portrait", drafts),
  });
}

/** 6x4 (4x6 landscape): 1218 x 812 px. Name and company come from variables. */
function nameBadge(): LabelDocument {
  return doc(t("library.template.badge.name"), "4x6", "landscape", [
    {
      kind: "rect",
      x: 24,
      y: 24,
      widthPx: 1170,
      heightPx: 764,
      rotation: 0,
      strokeWidthPx: 6,
      filled: false,
      cornerRadiusPx: 32,
    },
    {
      ...text,
      x: 60,
      y: 70,
      widthPx: 1098,
      heightPx: 100,
      fontSizePx: 72,
      bold: true,
      align: "center",
      text: "HELLO, my name is",
    },
    rule(120, 200, 978, 4),
    {
      ...text,
      x: 60,
      y: 260,
      widthPx: 1098,
      heightPx: 200,
      fontSizePx: 140,
      bold: true,
      align: "center",
      verticalAlign: "middle",
      text: "Ada Lovelace",
      binding: "name",
      // A long value shrinks to fit the badge rather than being cut off.
      shrinkToFit: true,
    },
    {
      ...text,
      x: 60,
      y: 520,
      widthPx: 1098,
      heightPx: 100,
      fontSizePx: 64,
      align: "center",
      verticalAlign: "middle",
      text: "Analytical Engines Ltd",
      binding: "company",
      shrinkToFit: true,
    },
  ]);
}

/**
 * A template's name and description in the current language: getters, so a
 * picker reading `template.name` gets the word for the language it is in.
 * The sample text on the labels themselves stays English: it is placeholder
 * content to type over, not interface.
 */
function named(
  id: "shipping" | "product" | "badge",
  rest: Omit<LabelTemplate, "id" | "name" | "description">,
): LabelTemplate {
  return {
    id,
    get name() {
      return t(`library.template.${id}.name` as const);
    },
    get description() {
      return t(`library.template.${id}.description` as const);
    },
    ...rest,
  };
}

export const TEMPLATES: readonly LabelTemplate[] = [
  named("shipping", { variables: [], build: shippingLabel }),
  named("product", { variables: [], build: productLabel }),
  named("badge", { variables: ["name", "company"], build: nameBadge }),
];

/**
 * The template, laid into the label being edited.
 *
 * Keeps the label's id, so it stays the same library entry, and its name unless
 * that is still a default "Untitled" one.
 */
export function applyTemplate(current: LabelDocument, template: LabelTemplate): LabelDocument {
  // Templates are drawn at 203 DPI; on a 300 DPI label, convert rather than
  // silently switching the label back to 203.
  const built = setDocumentDpi(template.build(), current.dpi);
  const name = current.name.trim();
  const untitled =
    name === "" || name.startsWith("Untitled") || name.startsWith(t("library.untitled"));
  return { ...built, id: current.id, name: untitled ? built.name : current.name };
}
