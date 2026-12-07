import { describe, expect, it } from "vite-plus/test";

import { createDocument, renameDocument } from "../editor/operations.ts";
import { saveState } from "./SaveIndicator.tsx";

describe("saveState", () => {
  const saved = createDocument();

  it("is saved when the open document is the one last written", () => {
    expect(saveState(saved, saved, null)).toBe("saved");
  });

  it("is saving while there are edits the autosaver has not written yet", () => {
    expect(saveState(renameDocument(saved, "Bins"), saved, null)).toBe("saving");
  });

  it("is an error whenever the last write failed", () => {
    expect(saveState(saved, saved, "Browser storage is full.")).toBe("error");
  });
});
