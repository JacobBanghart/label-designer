/**
 * What the Print button says, and what the app reports after printing.
 *
 * The old report was "Sent to print dialog." even when the label had gone
 * straight to a USB printer with no dialog at all. These say what actually
 * happened, by which route, and how many labels.
 */

export interface PrintRoute {
  /** True when printing goes straight to a USB printer, no dialog. */
  usb: boolean;
  /** The USB printer's product name, when known. */
  printerName?: string | null;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Scale advice for the dialog route; the dialog's default "fit" rescales. */
export const DIALOG_SCALE_TIP = "Set scale to 100% (Actual size) in the dialog";

/** The Print button: how many labels a click will print. */
export function printButtonLabel(labelCount: number): string {
  return labelCount > 1 ? `Print ${labelCount} labels` : "Print";
}

/** Reported once the labels are handed off. */
export function printedMessage(route: PrintRoute, labelCount: number, copies: number): string {
  const each = copies > 1 ? `, ${copies} copies each,` : "";
  if (route.usb) {
    const printer = route.printerName?.trim() || "the printer";
    return `Sent ${plural(labelCount, "label")}${each} to ${printer} over USB.`;
  }
  const what = labelCount > 1 ? ` with ${plural(labelCount, "label")}` : "";
  return `Opened the print dialog${what}. ${DIALOG_SCALE_TIP}.`;
}
