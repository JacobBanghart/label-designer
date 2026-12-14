import { describe, expect, it } from "vite-plus/test";

import { liveEditorUrl } from "./testCopy.ts";

describe("liveEditorUrl", () => {
  it("is null on a real build", () => {
    expect(liveEditorUrl("en", "")).toBeNull();
  });

  it("opens the real site's editor in the same language", () => {
    expect(liveEditorUrl("en", "https://labels.example")).toBe("https://labels.example/app");
    expect(liveEditorUrl("de", "https://labels.example")).toBe(
      "https://labels.example/app?lang=de",
    );
  });
});
