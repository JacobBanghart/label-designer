import { describe, expect, it } from "vite-plus/test";

import { boundValue } from "./BindingField.tsx";

const preview = { record: { Name: "Widget", sku: "" }, index: 0, count: 3 };

describe("boundValue", () => {
  // The inspector used to show the element's own fallback while the canvas
  // showed the record's value, so the two disagreed about what would print.
  it("shows the previewed record's value, not the fallback", () => {
    expect(boundValue("Name", "Fallback", preview)).toEqual({ text: "Widget", fromData: true });
  });

  it("matches the column the way printing does, ignoring case and spaces", () => {
    expect(boundValue(" name ", "Fallback", preview).text).toBe("Widget");
  });

  it("shows an empty cell as empty, because that is what prints", () => {
    expect(boundValue("sku", "BIN-001", preview)).toEqual({ text: "", fromData: true });
  });

  it("falls back to the element's own value when there is no such column", () => {
    expect(boundValue("missing", "Fallback", preview)).toEqual({
      text: "Fallback",
      fromData: false,
    });
  });

  it("falls back when there is no record to preview", () => {
    expect(boundValue("Name", "Fallback", undefined)).toEqual({
      text: "Fallback",
      fromData: false,
    });
  });
});
