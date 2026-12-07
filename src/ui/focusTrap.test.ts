import { describe, expect, it } from "vite-plus/test";

import { trapTarget } from "./focusTrap.ts";

describe("trapTarget", () => {
  const items = ["close", "link", "ok"];

  it("wraps Tab from the last item to the first", () => {
    expect(trapTarget(items, "ok", false)).toBe("close");
  });

  it("wraps Shift+Tab from the first item to the last", () => {
    expect(trapTarget(items, "close", true)).toBe("ok");
  });

  it("lets the browser handle moves that stay inside", () => {
    expect(trapTarget(items, "close", false)).toBeNull();
    expect(trapTarget(items, "ok", true)).toBeNull();
  });

  it("enters at an end when focus is on the dialog itself", () => {
    expect(trapTarget(items, null, false)).toBe("close");
    expect(trapTarget(items, null, true)).toBe("ok");
    expect(trapTarget(items, "elsewhere", false)).toBe("close");
  });

  it("does nothing for a dialog with nothing focusable", () => {
    expect(trapTarget([], null, false)).toBeNull();
  });
});
