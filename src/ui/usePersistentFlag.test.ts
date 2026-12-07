import { describe, expect, it } from "vite-plus/test";

import { readFlag } from "./usePersistentFlag.ts";

const storage = (values: Record<string, string>) => ({
  getItem: (key: string) => values[key] ?? null,
});

describe("readFlag", () => {
  it("reads back a stored on or off", () => {
    expect(readFlag("k", false, storage({ k: "1" }))).toBe(true);
    expect(readFlag("k", true, storage({ k: "0" }))).toBe(false);
  });

  it("uses the default when nothing, or nothing sensible, is stored", () => {
    expect(readFlag("k", true, storage({}))).toBe(true);
    expect(readFlag("k", false, storage({ k: "yes" }))).toBe(false);
  });

  it("uses the default when storage is unavailable or throws", () => {
    expect(readFlag("k", true, null)).toBe(true);
    const throwing = {
      getItem: () => {
        throw new Error("denied");
      },
    };
    expect(readFlag("k", true, throwing)).toBe(true);
  });
});
