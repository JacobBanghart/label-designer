import { describe, expect, it } from "vite-plus/test";

import { AUTO_CLEAR_MS, createStatus, liveness } from "./status.ts";

describe("createStatus", () => {
  it("clears success and info by itself", () => {
    expect(createStatus("success", "Sent.").autoClearMs).toBe(AUTO_CLEAR_MS);
    expect(createStatus("info", "Imported page 1 of 3.").autoClearMs).toBe(AUTO_CLEAR_MS);
  });

  it("keeps warnings and errors until they are dismissed or replaced", () => {
    expect(createStatus("warning", "Careful.").autoClearMs).toBeNull();
    expect(createStatus("error", "Print failed.").autoClearMs).toBeNull();
  });

  // Progress must not vanish while the work it describes is still running.
  it("keeps a sticky info message", () => {
    expect(createStatus("info", "Rendering...", { sticky: true }).autoClearMs).toBeNull();
  });

  it("gives every message its own id, so repeating one restarts its timer", () => {
    expect(createStatus("info", "Same").id).not.toBe(createStatus("info", "Same").id);
  });
});

describe("liveness", () => {
  it("interrupts only for errors", () => {
    expect(liveness("error")).toBe("assertive");
    expect(liveness("warning")).toBe("polite");
    expect(liveness("success")).toBe("polite");
    expect(liveness("info")).toBe("polite");
  });
});
