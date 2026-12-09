import { describe, expect, it } from "vite-plus/test";

import { importKind } from "./importKind.ts";

describe("importKind", () => {
  it("opens a label design", () => {
    expect(importKind({ name: "shipping.json", type: "application/json" })).toBe("label");
    expect(importKind({ name: "shipping.JSON", type: "" })).toBe("label");
  });

  // A shipping-label PDF was refused by Import and only worked through Image.
  it("places a PDF or image on the label", () => {
    expect(importKind({ name: "label.pdf", type: "application/pdf" })).toBe("artwork");
    expect(importKind({ name: "label.PDF", type: "" })).toBe("artwork");
    expect(importKind({ name: "logo.png", type: "image/png" })).toBe("artwork");
    expect(importKind({ name: "logo.svg", type: "image/svg+xml" })).toBe("artwork");
  });

  it("loads a CSV as merge data", () => {
    expect(importKind({ name: "orders.csv", type: "text/csv" })).toBe("data");
    expect(importKind({ name: "orders.csv", type: "application/vnd.ms-excel" })).toBe("data");
  });

  it("loads a spreadsheet as merge data", () => {
    expect(importKind({ name: "orders.xlsx", type: "" })).toBe("data");
    expect(importKind({ name: "Orders.ODS", type: "" })).toBe("data");
    expect(
      importKind({
        name: "export",
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
    ).toBe("data");
  });

  it("has nothing to do with anything else", () => {
    expect(importKind({ name: "notes.docx", type: "application/msword" })).toBeNull();
    expect(importKind({ name: "README", type: "" })).toBeNull();
  });
});
