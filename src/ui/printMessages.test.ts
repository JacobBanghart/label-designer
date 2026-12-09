import { describe, expect, it } from "vite-plus/test";

import {
  needsPrintConfirm,
  printButtonLabel,
  printButtonShort,
  printConfirm,
  printedMessage,
  printTotal,
  renderingMessage,
} from "./printMessages.ts";

describe("printTotal", () => {
  it("counts labels off the roll: records times copies", () => {
    expect(printTotal({ records: 1, copies: 1 })).toBe(1);
    expect(printTotal({ records: 3, copies: 2 })).toBe(6);
    expect(printTotal({ records: 1, copies: 4 })).toBe(4);
  });
});

describe("printButtonLabel", () => {
  it("shows the merge count, so a click is not a surprise", () => {
    expect(printButtonLabel({ records: 1, copies: 1 })).toBe("Print");
    expect(printButtonLabel({ records: 24, copies: 1 })).toBe("Print 24 labels");
  });

  // It used to say "Print 3 labels" while the confirm asked about 6.
  it("includes copies, so the button and the confirm agree", () => {
    const run = { records: 3, copies: 2 };
    expect(printButtonLabel(run)).toBe("Print 6 labels");
    expect(printConfirm(run).title).toBe("Print 6 labels?");
    expect(printConfirm(run).confirm).toBe("Print 6");
    expect(printButtonLabel({ records: 1, copies: 3 })).toBe("Print 3 labels");
  });
});

describe("needsPrintConfirm", () => {
  it("asks only for runs over ten labels", () => {
    expect(needsPrintConfirm({ records: 3, copies: 1 })).toBe(false);
    expect(needsPrintConfirm({ records: 5, copies: 2 })).toBe(false);
    expect(needsPrintConfirm({ records: 11, copies: 1 })).toBe(true);
    expect(needsPrintConfirm({ records: 6, copies: 2 })).toBe(true);
    expect(needsPrintConfirm({ records: 1, copies: 12 })).toBe(true);
  });

  it("explains where the number comes from", () => {
    expect(printConfirm({ records: 20, copies: 1 }).detail).toBe(
      "One for each of the 20 records in the Data tab.",
    );
    expect(printConfirm({ records: 6, copies: 2 }).detail).toBe("6 records, 2 copies of each.");
    expect(printConfirm({ records: 1, copies: 12 }).detail).toBe("12 copies of this label.");
  });
});

describe("printedMessage", () => {
  // A USB print used to report "Sent to print dialog."
  it("names the USB printer when that is the route", () => {
    expect(
      printedMessage({ usb: true, printerName: "Rollo X1040" }, { records: 1, copies: 1 }),
    ).toBe("Sent 1 label to Rollo X1040 over USB.");
    expect(printedMessage({ usb: true }, { records: 3, copies: 2 })).toBe(
      "Sent 6 labels (3 records × 2 copies) to the printer over USB.",
    );
  });

  it("uses the same total as the button on the dialog route", () => {
    expect(printedMessage({ usb: false }, { records: 1, copies: 1 })).toBe(
      "Sent 1 label to the print dialog.",
    );
    expect(printedMessage({ usb: false }, { records: 12, copies: 1 })).toBe(
      "Sent 12 labels to the print dialog.",
    );
    expect(printedMessage({ usb: false }, { records: 1, copies: 3 })).toBe(
      "Sent 3 labels to the print dialog.",
    );
  });

  it("says how many are being prepared", () => {
    expect(renderingMessage({ records: 3, copies: 2 })).toBe("Preparing 6 labels...");
    expect(renderingMessage({ records: 1, copies: 1 })).toBe("Preparing the label...");
  });
});

describe("printedMessage, other routes", () => {
  it("names the serial port and the text queue", () => {
    expect(
      printedMessage(
        { usb: true, via: "serial", printerName: "USB serial 0a5f:0164" },
        {
          records: 1,
          copies: 1,
        },
      ),
    ).toBe("Sent 1 label to USB serial 0a5f:0164 over the serial port.");
    expect(printedMessage({ usb: false, text: true }, { records: 2, copies: 1 })).toBe(
      "Sent 2 labels to the print dialog as ZPL text.",
    );
  });
});

describe("printButtonShort", () => {
  it("drops the noun for the narrow toolbar", () => {
    expect(printButtonShort({ records: 1, copies: 1 })).toBe("Print");
    expect(printButtonShort({ records: 120, copies: 1 })).toBe("Print 120");
  });
});
