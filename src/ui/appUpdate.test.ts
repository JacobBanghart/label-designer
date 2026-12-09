import { describe, expect, it } from "vite-plus/test";

import { BUILD_ID, waitingAction } from "./appUpdate.ts";

describe("app updates", () => {
  it("has an id for this build", () => {
    expect(BUILD_ID.length).toBeGreaterThan(0);
  });

  it("takes over silently when the waiting worker holds the build already running", () => {
    expect(waitingAction("abc", "abc")).toBe("adopt");
  });

  it("offers a newer build, or one it cannot identify, rather than swapping it in", () => {
    expect(waitingAction("def", "abc")).toBe("offer");
    expect(waitingAction(null, "abc")).toBe("offer");
  });
});
