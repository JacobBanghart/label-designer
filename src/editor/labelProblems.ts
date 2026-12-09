/**
 * Everything known to be wrong with one label before it prints, each with the
 * same one-click fix the canvas and inspector offer for it:
 *
 *   - a barcode that will not encode (blocking: it would print as nothing);
 *   - elements past the label's edge, cut off on print -- "Move onto label";
 *   - elements on the label but where the printer can't print (a receipt's
 *     or Brother DK label's unprintable bands) -- the same fix;
 *   - text that does not fit its box, printed cut off -- "Shrink to fit";
 *   - an image whose 1-bit result loses most of its ink -- "Use Photo".
 *
 * The print confirmation lists these and always asks when there are any. It
 * used to check merge runs only, so a single label with clipped or cut-off
 * content printed with no question at all.
 */

import {
  isBarcodeElement,
  isImageElement,
  isTextElement,
  type Element,
  type LabelDocument,
} from "../core/document.ts";
import { layoutText, type TextMeasureContext } from "../core/textLayout.ts";
import { outOfBoundsIds, unprintableBandIds } from "./bounds.ts";
import { barcodeProblems } from "./preflight.ts";

export type LabelFix =
  /** Move the elements back onto the label (store action clampIntoBounds). */
  | { kind: "clamp"; label: "Move onto label" }
  /** Turn shrink-to-fit on. */
  | { kind: "shrink"; label: "Shrink to fit" }
  /** Switch the image to the dithered Photo mode. */
  | { kind: "dither"; label: "Use Photo" };

export interface LabelProblem {
  kind: "barcode" | "off-label" | "unprintable" | "overflow" | "ink";
  /** The elements concerned, for Select and for the fix. */
  ids: readonly string[];
  message: string;
  /** True when the label cannot print at all while this stands. */
  blocking: boolean;
  fix: LabelFix | null;
}

export interface LabelProblemOptions {
  /** Measures text in the browser's fonts; without it overflow is not checked. */
  measure?: TextMeasureContext | null;
  /** Images whose 1-bit result loses most of their ink (see ui/useImageInk.ts). */
  inkLossIds?: ReadonlySet<string>;
  /**
   * For a merge run: leave out what the run checks per record -- barcodes and
   * bound text -- so the run's own list is not repeated.
   */
  merging?: boolean;
}

const QUOTE_MAX = 24;

function quoted(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return `“${flat.length > QUOTE_MAX ? `${flat.slice(0, QUOTE_MAX - 1)}…` : flat}”`;
}

function describe(el: Element): string {
  if (isTextElement(el)) return el.text.trim() ? `Text ${quoted(el.text)}` : "Empty text";
  if (isBarcodeElement(el)) return el.value ? `Barcode ${quoted(el.value)}` : "An empty barcode";
  if (isImageElement(el)) return "An image";
  return "A shape";
}

/** The problems with `doc` as it will print, blocking ones first. */
export function labelProblems(
  doc: LabelDocument,
  options: LabelProblemOptions = {},
): LabelProblem[] {
  const { measure, inkLossIds, merging = false } = options;
  const blocking: LabelProblem[] = [];
  const soft: LabelProblem[] = [];
  const byId = new Map(doc.elements.map((el) => [el.id, el]));

  if (!merging) {
    for (const problem of barcodeProblems(doc)) {
      const el = byId.get(problem.elementId)!;
      blocking.push({
        kind: "barcode",
        ids: [problem.elementId],
        message: `${describe(el)} won’t print: ${problem.message}.`,
        blocking: true,
        fix: null,
      });
    }
  }

  const inBand = new Set(unprintableBandIds(doc));
  const clipped = outOfBoundsIds(doc).filter((id) => !inBand.has(id));
  if (clipped.length > 0) {
    soft.push({
      kind: "off-label",
      ids: clipped,
      message:
        clipped.length === 1
          ? `${describe(byId.get(clipped[0]!)!)} extends past the label and will be cut off.`
          : `${clipped.length} elements extend past the label and will be cut off.`,
      blocking: false,
      fix: { kind: "clamp", label: "Move onto label" },
    });
  }
  if (inBand.size > 0) {
    const ids = [...inBand];
    soft.push({
      kind: "unprintable",
      ids,
      message:
        ids.length === 1
          ? `${describe(byId.get(ids[0]!)!)} sits where the printer can’t print and will be cut off.`
          : `${ids.length} elements sit where the printer can’t print and will be cut off.`,
      blocking: false,
      fix: { kind: "clamp", label: "Move onto label" },
    });
  }

  for (const el of doc.elements) {
    if (isTextElement(el)) {
      if (!measure || (merging && el.binding)) continue;
      if (!layoutText(measure, el).overflow) continue;
      soft.push({
        kind: "overflow",
        ids: [el.id],
        message: `${describe(el)} doesn’t fit its box and will be cut off.`,
        blocking: false,
        fix: el.shrinkToFit ? null : { kind: "shrink", label: "Shrink to fit" },
      });
    } else if (isImageElement(el) && inkLossIds?.has(el.id)) {
      soft.push({
        kind: "ink",
        ids: [el.id],
        message: "Most of an image won’t print: its grays are lighter than the 1-bit cut-off.",
        blocking: false,
        fix: el.halftone === "dither" ? null : { kind: "dither", label: "Use Photo" },
      });
    }
  }

  return [...blocking, ...grouped(soft)];
}

/**
 * Several texts that don't fit, or several images that lose their ink, as one
 * line each with one fix for all of them: six identical lines with six
 * identical buttons buried the dialog's actions on a phone.
 */
function grouped(problems: LabelProblem[]): LabelProblem[] {
  const out: LabelProblem[] = [];
  const groups = new Map<string, LabelProblem[]>();
  for (const problem of problems) {
    if (problem.kind !== "overflow" && problem.kind !== "ink") {
      out.push(problem);
      continue;
    }
    const key = `${problem.kind}:${problem.fix?.kind ?? "none"}`;
    groups.set(key, [...(groups.get(key) ?? []), problem]);
  }
  for (const members of groups.values()) {
    const first = members[0]!;
    if (members.length === 1) {
      out.push(first);
      continue;
    }
    const n = members.length;
    out.push({
      ...first,
      ids: members.flatMap((p) => p.ids),
      message:
        first.kind === "overflow"
          ? `${n} texts don’t fit their boxes and will be cut off.`
          : `Most of ${n} images won’t print: their grays are lighter than the 1-bit cut-off.`,
    });
  }
  return out;
}
