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

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Scale advice for the dialog route; the dialog's default "fit" rescales. */
export const DIALOG_SCALE_TIP = "Set scale to 100% (Actual size) in the dialog";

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
  return `${plural(run.records, "record")} × ${run.copies} copies`;
}

/** The Print button: how many labels a click will print. */
export function printButtonLabel(run: PrintRun | number): string {
  const total = typeof run === "number" ? run : printTotal(run);
  return total > 1 ? `Print ${total} labels` : "Print";
}

/** The confirm shown before a large run. */
export function printConfirm(run: PrintRun): { title: string; detail: string; confirm: string } {
  const total = printTotal(run);
  return {
    title: `Print ${total} labels?`,
    detail:
      run.records > 1 && run.copies > 1
        ? `${run.records} records, ${run.copies} copies of each.`
        : run.records > 1
          ? `One for each of the ${run.records} records in the Data tab.`
          : `${run.copies} copies of this label.`,
    confirm: `Print ${total}`,
  };
}

/** Shown while the run is being rendered. */
export function renderingMessage(run: PrintRun): string {
  const total = printTotal(run);
  return total > 1 ? `Preparing ${total} labels...` : "Preparing the label...";
}

/** Reported once the labels are handed off. */
export function printedMessage(route: PrintRoute, run: PrintRun): string {
  const total = printTotal(run);
  const breakdown = printBreakdown(run);
  const what = `${plural(total, "label")}${breakdown ? ` (${breakdown})` : ""}`;
  if (route.usb) {
    const printer = route.printerName?.trim() || "the printer";
    return `Sent ${what} to ${printer} over ${route.via === "serial" ? "the serial port" : "USB"}.`;
  }
  if (route.text) return `Sent ${what} to the print dialog as ZPL text.`;
  return `Sent ${what} to the print dialog.`;
}
