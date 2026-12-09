/**
 * What the Print button says, whether a run asks first, and what the app
 * reports after printing.
 *
 * The old report was "Sent to print dialog." even when the label had gone
 * straight to a USB printer with no dialog at all. These say what actually
 * happened, by which route, and how many labels.
 *
 * Every count here is the number of labels that come off the roll: records
 * times copies. The button used to count records only, so "Print 3 labels"
 * was followed by a confirm asking about 6.
 */

import { t } from "../i18n/index.ts";

export interface PrintRoute {
  /** True when printing goes straight to a printer, no dialog (USB or serial). */
  usb: boolean;
  /** How a no-dialog print got there; USB unless said otherwise. */
  via?: "serial";
  /** The label went as ZPL text to the dialog, for a text-only queue. */
  text?: boolean;
  /** The USB printer's product name, when known. */
  printerName?: string | null;
}

/** What one click on Print produces. */
export interface PrintRun {
  /** Distinct labels: merge records, or 1 without a merge. */
  records: number;
  /** Copies of each. */
  copies: number;
}

/**
 * Runs larger than this ask before printing. Below it the button has already
 * said how many, and a confirm for three labels is just a second click.
 */
export const CONFIRM_ABOVE = 10;

/** Labels off the roll. */
export function printTotal(run: PrintRun): number {
  return Math.max(1, run.records) * Math.max(1, run.copies);
}

/** Whether a run is big enough to confirm before it starts. */
export function needsPrintConfirm(run: PrintRun): boolean {
  return printTotal(run) > CONFIRM_ABOVE;
}

/** "3 records × 2 copies", or null when there is nothing to break down. */
export function printBreakdown(run: PrintRun): string | null {
  if (run.copies <= 1 || run.records <= 1) return null;
  return t("print.breakdown", { records: run.records, copies: run.copies });
}

/** The Print button: how many labels a click will print. */
export function printButtonLabel(run: PrintRun | number): string {
  const total = typeof run === "number" ? run : printTotal(run);
  return total > 1 ? t("print.button.count", { count: total }) : t("print.button");
}

/**
 * The Print button's text where the toolbar is tight (721–1439 px wide):
 * "Print 120" rather than "Print 120 labels". The full text stays its name.
 */
export function printButtonShort(run: PrintRun | number): string {
  const total = typeof run === "number" ? run : printTotal(run);
  return total > 1 ? t("print.button.short", { count: total }) : t("print.button");
}

/** The confirm shown before a large run. */
export function printConfirm(run: PrintRun): { title: string; detail: string; confirm: string } {
  const total = printTotal(run);
  return {
    title: t("print.confirm.title", { count: total }),
    detail:
      run.records > 1 && run.copies > 1
        ? t("print.confirm.recordsCopies", { records: run.records, copies: run.copies })
        : run.records > 1
          ? t("print.confirm.records", { records: run.records })
          : t("print.confirm.copies", { copies: run.copies }),
    confirm: t("print.confirm.go", { count: total }),
  };
}

/** Shown while the run is being rendered. */
export function renderingMessage(run: PrintRun): string {
  const total = printTotal(run);
  return total > 1 ? t("print.preparing.count", { count: total }) : t("print.preparing.one");
}

/** Reported once the labels are handed off. */
export function printedMessage(route: PrintRoute, run: PrintRun): string {
  const total = printTotal(run);
  const breakdown = printBreakdown(run);
  const labels = breakdown
    ? t("print.sent.labelsBreakdown", { count: total, breakdown })
    : t("print.sent.labels", { count: total });
  if (route.usb) {
    const printer = route.printerName?.trim();
    const via = route.via === "serial" ? "serial" : "usb";
    return printer
      ? t("print.sent.printer", { labels, printer, via })
      : t("print.sent.thePrinter", { labels, via });
  }
  if (route.text) return t("print.sent.dialogText", { labels });
  return t("print.sent.dialog", { labels });
}
