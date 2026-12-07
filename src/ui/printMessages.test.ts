import { describe, expect, it } from "vite-plus/test";

import { printButtonLabel, printedMessage } from "./printMessages.ts";

describe("printedMessage", () => {
  // A USB print used to report "Sent to print dialog."
  it("names the USB printer when that is the route", () => {
    expect(printedMessage({ usb: true, printerName: "Rollo X1040" }, 1, 1)).toBe(
      "Sent 1 label to Rollo X1040 over USB.",
    );
    expect(printedMessage({ usb: true }, 3, 2)).toBe(
      "Sent 3 labels, 2 copies each, to the printer over USB.",
    );
  });

  it("says the dialog opened, with the scale advice, on the dialog route", () => {
    expect(printedMessage({ usb: false }, 1, 1)).toBe(
      "Opened the print dialog. Set scale to 100% (Actual size) in the dialog.",
    );
    expect(printedMessage({ usb: false }, 12, 1)).toMatch(
      /^Opened the print dialog with 12 labels\./,
    );
  });
});

describe("printButtonLabel", () => {
  it("shows the merge count, so a click is not a surprise", () => {
    expect(printButtonLabel(1)).toBe("Print");
    expect(printButtonLabel(24)).toBe("Print 24 labels");
  });
});
