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
import { t } from "../i18n/index.ts";

/** A fix, and its button's text in the current language. */
export type LabelFix =
  /** Move the elements back onto the label (store action clampIntoBounds): "Move onto label". */
  | { kind: "clamp"; label: string }
  /** Turn shrink-to-fit on: "Shrink to fit". */
  | { kind: "shrink"; label: string }
  /** Switch the image to the dithered Photo mode: "Use Photo". */
  | { kind: "dither"; label: string };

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

/** The element as the subject of a sentence: "Text “Ship to”", "An image". */
function describe(el: Element): string {
  if (isTextElement(el)) {
    return el.text.trim()
      ? t("inspector.problems.subject.text", { text: quoted(el.text) })
      : t("inspector.problems.subject.emptyText");
  }
  if (isBarcodeElement(el)) {
    return el.value
      ? t("inspector.problems.subject.barcode", { value: quoted(el.value) })
      : t("inspector.problems.subject.emptyBarcode");
  }
  if (isImageElement(el)) return t("inspector.problems.subject.image");
  return t("inspector.problems.subject.shape");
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
        message: t("inspector.problems.barcode", {
          subject: describe(el),
          reason: problem.message,
        }),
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
          ? t("inspector.problems.offLabelOne", { subject: describe(byId.get(clipped[0]!)!) })
          : t("inspector.problems.offLabel", { count: clipped.length }),
      blocking: false,
      fix: { kind: "clamp", label: t("inspector.moveOntoLabel") },
    });
  }
  if (inBand.size > 0) {
    const ids = [...inBand];
    soft.push({
      kind: "unprintable",
      ids,
      message:
        ids.length === 1
          ? t("inspector.problems.inBandOne", { subject: describe(byId.get(ids[0]!)!) })
          : t("inspector.problems.inBand", { count: ids.length }),
      blocking: false,
      fix: { kind: "clamp", label: t("inspector.moveOntoLabel") },
    });
  }

  for (const el of doc.elements) {
    if (isTextElement(el)) {
      if (!measure || (merging && el.binding)) continue;
      if (!layoutText(measure, el).overflow) continue;
      soft.push({
        kind: "overflow",
        ids: [el.id],
        message: t("inspector.problems.overflowOne", { subject: describe(el) }),
        blocking: false,
        fix: el.shrinkToFit ? null : { kind: "shrink", label: t("inspector.fit.shrinkToFit") },
      });
    } else if (isImageElement(el) && inkLossIds?.has(el.id)) {
      soft.push({
        kind: "ink",
        ids: [el.id],
        message: t("inspector.problems.inkOne"),
        blocking: false,
        fix:
          el.halftone === "dither"
            ? null
            : { kind: "dither", label: t("inspector.image.usePhoto") },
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
          ? t("inspector.problems.overflowMany", { count: n })
          : t("inspector.problems.inkMany", { count: n }),
    });
  }
  return out;
}
