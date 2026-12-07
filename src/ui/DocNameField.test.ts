import { describe, expect, it } from "vite-plus/test";

import { createDocument } from "../editor/operations.ts";
import { editorReducer, type EditorAction, type EditorState } from "../editor/store.ts";
import { createHistory } from "../editor/history.ts";
import { nameKeyAction } from "./DocNameField.tsx";

describe("nameKeyAction", () => {
  it("Enter keeps the name, Escape reverts it, other keys type", () => {
    expect(nameKeyAction("Enter")).toBe("commit");
    expect(nameKeyAction("Escape")).toBe("revert");
    expect(nameKeyAction("a")).toBeNull();
  });
});

describe("reverting a rename", () => {
  it("one undo after a field visit puts back exactly the name it had on entry", () => {
    const doc = { ...createDocument(), name: "Before" };
    let state: EditorState = { history: createHistory(doc), selectedIds: [] };
    const run = (action: EditorAction) => (state = editorReducer(state, action));
    // An earlier, separate rename that Escape must not touch.
    run({ type: "rename", name: "Earlier" });
    run({ type: "beginGesture" });
    for (const name of ["E", "Ea", "Eat"]) run({ type: "rename", name, transient: true });
    run({ type: "undo" });
    expect(state.history.present.name).toBe("Earlier");
  });
});
