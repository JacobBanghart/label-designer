/**
 * What to check before printing, for this label size and this route.
 *
 * The dialog route is where prints go wrong: every browser's dialog defaults to
 * fitting the page to the paper, adding margins and stamping a header with the
 * date and URL, and any one of those rescales a 1-bit label into mush or pushes
 * it off the stock. "Set scale to 100%" alone was the only advice, and it is
 * one of five settings that matter. The USB route has no dialog, so its
 * checklist is about the printer's own settings instead.
 *
 * Pure, so the wording for each size and route is tested; PrintChecklist.tsx
 * renders it wherever it is shown.
 */

import { stockDimensions } from "../core/label.ts";

/**
 * "usb": straight to a printer with no dialog (USB or a serial port).
 * "dialog": the system print dialog with the printer's driver.
 * "text": the dialog, but the label goes as ZPL text to a Windows Generic /
 * Text Only queue (transports/textqueue).
 */
export type PrintRouteKind = "usb" | "dialog" | "text";

export interface PrintChecklistInput {
  /** The label's printed width and height, orientation applied. */
  widthIn: number;
  heightIn: number;
  route: PrintRouteKind;
  /** Whether this browser can print over USB at all (no on phones, Safari, Firefox). */
  webUsb: boolean;
  /** A USB printer is paired, though Print may be set to use the dialog. */
  usbPaired?: boolean;
  /** The paired USB printer's name, for the USB route. */
  printerName?: string | null;
  /**
   * The primary pointer is a finger: a phone or tablet. Decides the advice
   * when there is no WebUSB -- a desktop Firefox or Safari is not a phone and
   * must not be told it is one.
   */
  touch?: boolean;
  /** The document's resolution, which the printer's has to match. */
  dpi?: number;
  /**
   * Shown in the Printer tab itself, where "in the Printer tab" would point at
   * the page the reader is already on, and the Connect button is just above.
   */
  inPrinterTab?: boolean;
  /**
   * Running on Windows: the paper size has to exist in the printer's driver
   * before the dialog can offer it, and direct USB is not an option.
   */
  windows?: boolean;
}

export interface ChecklistStep {
  /** The setting, as the dialog names it. */
  setting: string;
  /** What to set it to. */
  value: string;
}

export interface PrintChecklist {
  /** One line on which route Print takes. */
  intro: string;
  steps: readonly ChecklistStep[];
  /** A pointer to another route, when one would serve better. */
  alternative: string | null;
  /** Advice for this platform, when it has its own (Windows' driver settings). */
  tip: string | null;
  /**
   * Offer an Export PDF button beside the advice: on a phone or tablet, where
   * Export is tucked inside More and the PDF is the route that works.
   */
  exportPdf: boolean;
}

/**
 * The paper size to pick. A wide label is the same stock as a tall one turned
 * on its side, and printer drivers usually list only the tall form, so that is
 * named too. Stock measured in millimetres is given in millimetres, as the
 * Size menu names it (50 × 30 mm, not 1.97 × 1.18 in).
 */
export function paperSize(widthIn: number, heightIn: number): string {
  const { unit, width, height } = stockDimensions(widthIn, heightIn);
  const exact = `${width} × ${height} ${unit}`;
  if (widthIn <= heightIn) return exact;
  return `${exact} (or ${height} × ${width} ${unit}, Landscape)`;
}

/** "203 DPI — match your printer", or nothing when the DPI is not known. */
function resolutionStep(dpi: number | undefined): ChecklistStep[] {
  return dpi ? [{ setting: "Resolution", value: `${dpi} DPI — match your printer` }] : [];
}

/** The pointer to another route, when one would serve better. */
function alternative(input: PrintChecklistInput): string | null {
  // Windows' driver holds USB printers, so "connect over USB" would not work.
  if (input.windows) return null;
  if (!input.webUsb) {
    return input.touch
      ? "On a phone or tablet: export a PDF, then print it from your printer's app at 100%."
      : "To skip this dialog, open this page in Chrome or Edge and connect the printer over USB.";
  }
  if (input.usbPaired) return null;
  return input.inPrinterTab
    ? "Print often? Connect the printer above to skip the dialog."
    : "Print often? Connect the printer in the Printer tab to skip the dialog.";
}

export function printChecklist(input: PrintChecklistInput): PrintChecklist {
  if (input.route === "usb") {
    const printer = input.printerName?.trim() || "the USB printer";
    return {
      intro: `Print goes straight to ${printer}, with no dialog to set up.`,
      steps: [
        ...resolutionStep(input.dpi),
        { setting: "Upside down", value: "set Direction to Flipped" },
        { setting: "Off center", value: "adjust Offset X / Y, then Print test label" },
        { setting: "Faint or blotchy", value: "change Darkness" },
      ],
      alternative: null,
      tip: null,
      exportPdf: false,
    };
  }
  if (input.route === "text") {
    return {
      intro: "Print opens the dialog with the label as ZPL text, for the text-only queue:",
      steps: [
        { setting: "Printer", value: "your Generic / Text Only queue (e.g. Zebra RAW)" },
        { setting: "Other settings", value: "leave them: only the text reaches the printer" },
        ...resolutionStep(input.dpi),
      ],
      alternative: null,
      tip: "Any other printer prints pages of code. For an ordinary print, use the arrow beside Print.",
      exportPdf: false,
    };
  }
  return {
    intro: "Print opens the system print dialog. Set it up once like this:",
    steps: [
      { setting: "Printer", value: "your label printer, not Save as PDF" },
      { setting: "Paper size", value: paperSize(input.widthIn, input.heightIn) },
      { setting: "Margins", value: "None" },
      { setting: "Scale", value: "100% (Actual size), not Fit to page" },
      { setting: "Headers and footers", value: "Off" },
      ...resolutionStep(input.dpi),
    ],
    alternative: alternative(input),
    tip: input.windows ? windowsTip(input.widthIn, input.heightIn) : null,
    exportPdf: !input.webUsb && input.touch === true,
  };
}

/**
 * Windows lists only the paper sizes its driver offers, so a label size has
 * to be set there first. Short, because it is shown before every first print.
 */
export function windowsTip(widthIn: number, heightIn: number): string {
  return `On Windows, set the paper size to ${paperSize(widthIn, heightIn)} in the printer's Printing preferences (its driver), and keep scale at 100%.`;
}
