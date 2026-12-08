import { describe, expect, it } from "vite-plus/test";

import { PRINTER_DPI_KEY, readPrinterDpi } from "./printerDpi.ts";

const storage = (values: Record<string, string>) => ({
  getItem: (key: string) => values[key] ?? null,
});

describe("readPrinterDpi", () => {
  it("reads a stored resolution", () => {
    expect(readPrinterDpi(203, storage({ [PRINTER_DPI_KEY]: "300" }))).toBe(300);
  });

  it("starts from the open label's DPI when nothing is stored yet", () => {
    expect(readPrinterDpi(300, storage({}))).toBe(300);
    expect(readPrinterDpi(203, storage({}))).toBe(203);
  });

  it("ignores a resolution the app does not support", () => {
    expect(readPrinterDpi(203, storage({ [PRINTER_DPI_KEY]: "600" }))).toBe(203);
    expect(readPrinterDpi(999, storage({}))).toBe(203);
  });

  it("uses the fallback when storage throws", () => {
    const throwing = {
      getItem: () => {
        throw new Error("denied");
      },
    };
    expect(readPrinterDpi(300, throwing)).toBe(300);
  });
});
