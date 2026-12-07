/**
 * Document validation, migration, and file import/export.
 *
 * Storage itself lives in library.ts. This module owns the one thing every
 * entry point shares: turning untrusted JSON -- from localStorage or from a
 * file the user picked -- into a LabelDocument, or rejecting it.
 *
 * Everything loaded goes through migrate(), so a document written by an older
 * build is upgraded rather than rejected.
 */

import { SCHEMA_VERSION, type LabelDocument } from "../core/document.ts";
import {
  CUSTOM_SIZE_ID,
  LABEL_SIZES,
  isLabelSizeId,
  validateCustomSize,
  type CustomLabelSize,
  type DocumentSizeId,
} from "../core/label.ts";
import { DPI, SUPPORTED_DPIS, isSupportedDpi } from "../core/units.ts";
import { nextId } from "../editor/operations.ts";

export function migrate(raw: unknown): LabelDocument | null {
  if (typeof raw !== "object" || raw === null) return null;
  const doc = raw as Partial<LabelDocument>;

  if (typeof doc.id !== "string" || !Array.isArray(doc.elements)) return null;

  // Reject sizes this build does not know about rather than rendering a label
  // at the wrong physical dimensions. A custom size counts as known only with
  // dimensions that pass the same checks as the Custom size dialog.
  let sizeId: DocumentSizeId = isLabelSizeId(doc.sizeId) ? doc.sizeId : "4x6";
  let customSize: CustomLabelSize | undefined;
  if (doc.sizeId === CUSTOM_SIZE_ID) {
    const custom = validateCustomSize(doc.customSize);
    if (custom.ok) {
      sizeId = CUSTOM_SIZE_ID;
      customSize = custom.size;
    }
  }
  const orientation = doc.orientation === "landscape" ? "landscape" : "portrait";

  const version = typeof doc.schemaVersion === "number" ? doc.schemaVersion : 0;
  if (version > SCHEMA_VERSION) return null; // written by a newer build

  // v0 -> v1 was the introduction of schemaVersion itself; no field changes.
  //
  // customSize (with sizeId "custom") and a dpi other than 203 were added
  // without a bump for the same reason as verticalAlign below: every document
  // written before them is a preset-sized 203 DPI design, which is exactly how
  // it still loads.
  //
  // verticalAlign was added later without a schema bump because its absence is
  // unambiguous: "top" is exactly how those documents already rendered, so
  // defaulting it changes nothing about existing labels.
  const elements = doc.elements.map((el) =>
    el &&
    typeof el === "object" &&
    (el as { kind?: string }).kind === "text" &&
    (el as { verticalAlign?: unknown }).verticalAlign === undefined
      ? ({ ...el, verticalAlign: "top" } as LabelDocument["elements"][number])
      : (el as LabelDocument["elements"][number]),
  );
  return {
    schemaVersion: SCHEMA_VERSION,
    id: doc.id,
    name: typeof doc.name === "string" ? doc.name : "Untitled label",
    sizeId,
    ...(customSize ? { customSize } : {}),
    orientation,
    dpi: isSupportedDpi(doc.dpi) ? doc.dpi : DPI,
    elements,
  };
}

export function importJson(text: string): LabelDocument | null {
  const result = parseLabelFile(text);
  return result.ok ? result.doc : null;
}

export type LabelFileResult = { ok: true; doc: LabelDocument } | { ok: false; reason: string };

/** Every element kind this build can draw. */
const KNOWN_KINDS = new Set([
  "text",
  "rect",
  "ellipse",
  "line",
  "arrow",
  "freehand",
  "image",
  "barcode",
]);

/**
 * Parse a label file the user picked, saying exactly why when it is refused.
 *
 * "Not a valid label design" left people guessing whether they had picked the
 * wrong file, a damaged one, or one from a newer version. Each reason here
 * names the problem and, where there is one, the way out.
 *
 * Stricter than migrate() on one point: a size this build does not know is
 * refused, where storage falls back to 4x6. An import is a moment to say so;
 * quietly re-sizing a stranger's design is not.
 */
export function parseLabelFile(text: string): LabelFileResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return {
      ok: false,
      reason: "it is not a JSON file. Label designs are the .json files made by Export → JSON.",
    };
  }

  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return { ok: false, reason: "it is JSON, but not a label design (expected an object)." };
  }
  const doc = raw as Record<string, unknown>;

  if (!Array.isArray(doc.elements)) {
    return {
      ok: false,
      reason: 'it is JSON, but not a label design: it has no "elements" list.',
    };
  }

  if (typeof doc.schemaVersion === "number" && doc.schemaVersion > SCHEMA_VERSION) {
    return {
      ok: false,
      reason: `it was saved by a newer version of Label Designer (format ${doc.schemaVersion}; this one reads up to ${SCHEMA_VERSION}). Reload the page to update, then try again.`,
    };
  }

  if (doc.sizeId === CUSTOM_SIZE_ID) {
    const custom = validateCustomSize(doc.customSize);
    if (!custom.ok) {
      return { ok: false, reason: `it is for a custom label size, but ${custom.reason}` };
    }
  } else if (doc.sizeId !== undefined && !isLabelSizeId(doc.sizeId)) {
    return {
      ok: false,
      reason: `it is for a label size this version does not know (${JSON.stringify(doc.sizeId)}). Known sizes: ${LABEL_SIZES.map((size) => size.id).join(", ")}, or "custom" with a customSize.`,
    };
  }

  // Every pixel in the file is at this resolution, so a value this build does
  // not offer cannot be quietly replaced the way storage falls back.
  if (doc.dpi !== undefined && !isSupportedDpi(doc.dpi)) {
    return {
      ok: false,
      reason: `it is for a printer resolution this version does not support (${JSON.stringify(doc.dpi)} DPI). Supported: ${SUPPORTED_DPIS.join(" and ")} DPI.`,
    };
  }

  for (const [index, el] of doc.elements.entries()) {
    const kind =
      typeof el === "object" && el !== null ? (el as { kind?: unknown }).kind : undefined;
    if (typeof kind !== "string" || !KNOWN_KINDS.has(kind)) {
      return {
        ok: false,
        reason: `element ${index + 1} of ${doc.elements.length} is not something this version can draw${typeof kind === "string" ? ` (kind ${JSON.stringify(kind)})` : ""}.`,
      };
    }
  }

  // A design with no id is still a design; it just has not been saved before.
  const withId = typeof doc.id === "string" && doc.id !== "" ? doc : { ...doc, id: nextId("doc") };
  const migrated = migrate(withId);
  return migrated
    ? { ok: true, doc: migrated }
    : { ok: false, reason: "it could not be read as a label design." };
}

/** Trigger a browser download of the document as .json. */
export function downloadJson(doc: LabelDocument): void {
  const blob = new Blob([JSON.stringify(doc, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${doc.name.replace(/[^\w-]+/g, "-").toLowerCase()}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}
