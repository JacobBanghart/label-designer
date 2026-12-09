import { describe, expect, it } from "vite-plus/test";

import { paperSize, printChecklist } from "./printChecklist.ts";

const settings = (input: Parameters<typeof printChecklist>[0]) =>
  Object.fromEntries(printChecklist(input).steps.map((step) => [step.setting, step.value]));

describe("printChecklist, dialog route", () => {
  const dialog = { widthIn: 4, heightIn: 6, route: "dialog", webUsb: true } as const;

  it("covers every dialog setting that rescales or shifts a label", () => {
    expect(Object.keys(settings(dialog))).toEqual([
      "Printer",
      "Paper size",
      "Margins",
      "Scale",
      "Headers and footers",
    ]);
    expect(settings(dialog)).toMatchObject({
      "Paper size": "4 × 6 in",
      Margins: "None",
      "Headers and footers": "Off",
    });
    expect(settings(dialog).Scale).toMatch(/100%.*Actual size/);
  });

  it("names the label's own size, in both forms for a wide label", () => {
    expect(settings({ ...dialog, widthIn: 6, heightIn: 4 })["Paper size"]).toBe(
      "6 × 4 in (or 4 × 6 in, Landscape)",
    );
    expect(settings({ ...dialog, widthIn: 2, heightIn: 1 })["Paper size"]).toBe(
      "2 × 1 in (or 1 × 2 in, Landscape)",
    );
    expect(paperSize(1.08, 1.08)).toBe("1.08 × 1.08 in");
  });

  it("names custom stock as the Size menu does, inches or millimetres", () => {
    expect(paperSize(5, 3)).toBe("5 × 3 in (or 3 × 5 in, Landscape)");
    expect(paperSize(2.25, 1.25)).toBe("2.25 × 1.25 in (or 1.25 × 2.25 in, Landscape)");
    expect(paperSize(30 / 25.4, 50 / 25.4)).toBe("30 × 50 mm");
    expect(paperSize(50 / 25.4, 30 / 25.4)).toBe("50 × 30 mm (or 30 × 50 mm, Landscape)");
  });

  it("points phones and tablets at a PDF instead", () => {
    expect(printChecklist({ ...dialog, webUsb: false, touch: true }).alternative).toBe(
      "On a phone or tablet: export a PDF, then print it from your printer's app at 100%.",
    );
    // With the button right there: Export is inside More on a phone.
    expect(printChecklist({ ...dialog, webUsb: false, touch: true }).exportPdf).toBe(true);
    expect(printChecklist({ ...dialog, webUsb: false, touch: false }).exportPdf).toBe(false);
    expect(printChecklist(dialog).exportPdf).toBe(false);
  });

  // Desktop Firefox and Safari have no WebUSB, but they are not phones.
  it("points desktop browsers without WebUSB at Chrome or Edge, not at a phone", () => {
    const alternative = printChecklist({ ...dialog, webUsb: false, touch: false }).alternative;
    expect(alternative).toMatch(/Chrome or Edge/);
    expect(alternative).not.toMatch(/phone|tablet/);
  });

  it("points at connecting the printer, without naming the tab it is shown in", () => {
    expect(printChecklist(dialog).alternative).toMatch(/in the Printer tab/);
    expect(printChecklist({ ...dialog, inPrinterTab: true }).alternative).toBe(
      "Print often? Connect the printer above to skip the dialog.",
    );
    // Paired but set to use the dialog: connecting is not the advice.
    expect(printChecklist({ ...dialog, usbPaired: true }).alternative).toBeNull();
  });

  it("names the document's DPI for the printer to match", () => {
    expect(settings({ ...dialog, dpi: 203 }).Resolution).toBe("203 DPI — match your printer");
    expect(settings({ ...dialog, dpi: 300, route: "usb" }).Resolution).toBe(
      "300 DPI — match your printer",
    );
    expect(settings(dialog).Resolution).toBeUndefined();
  });
});

describe("printChecklist, USB route", () => {
  it("has no dialog steps, and names the printer", () => {
    const list = printChecklist({
      widthIn: 4,
      heightIn: 6,
      route: "usb",
      webUsb: true,
      printerName: "Rollo X1040",
    });
    expect(list.intro).toMatch(/Rollo X1040/);
    expect(list.steps.map((s) => s.setting)).not.toContain("Scale");
    expect(list.alternative).toBeNull();
  });
});

describe("printChecklist on Windows", () => {
  const dialog = { widthIn: 4, heightIn: 6, route: "dialog", webUsb: true } as const;

  it("says where the paper size is set, with the label's size and 100% scale", () => {
    const list = printChecklist({ ...dialog, windows: true });
    expect(list.tip).toBe(
      "On Windows, set the paper size to 4 × 6 in in the printer's Printing preferences (its driver), and keep scale at 100%.",
    );
    // Not "connect over USB": Windows' driver would refuse it.
    expect(list.alternative).toBeNull();
    expect(printChecklist(dialog).tip).toBeNull();
  });

  it("tells the text queue route to pick the text-only queue", () => {
    const list = printChecklist({ ...dialog, route: "text", windows: true });
    expect(settings({ ...dialog, route: "text" }).Printer).toMatch(/Generic \/ Text Only/);
    expect(list.steps.map((s) => s.setting)).not.toContain("Scale");
    expect(list.tip).toMatch(/pages of code/);
  });
});
