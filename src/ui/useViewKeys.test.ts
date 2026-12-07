import { describe, expect, it } from "vite-plus/test";

import { viewKey } from "./useViewKeys.ts";

const press = (
  key: string,
  mods: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean; code: string }> = {},
) => viewKey({ key, ctrlKey: false, metaKey: false, altKey: false, ...mods });

describe("viewKey", () => {
  it("maps Ctrl/Cmd with + - 0 to zoom in, out and fit", () => {
    expect(press("+", { ctrlKey: true })).toBe("in");
    expect(press("=", { metaKey: true })).toBe("in");
    expect(press("-", { ctrlKey: true })).toBe("out");
    expect(press("0", { metaKey: true })).toBe("fit");
    expect(press("x", { ctrlKey: true, code: "NumpadAdd" })).toBe("in");
  });

  it("ignores the keys without Ctrl/Cmd, so typing a minus still works", () => {
    expect(press("-")).toBeNull();
    expect(press("0")).toBeNull();
  });

  it("leaves Ctrl+Alt combinations alone", () => {
    expect(press("0", { ctrlKey: true, altKey: true })).toBeNull();
  });
});
