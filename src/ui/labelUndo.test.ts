import { describe, expect, it, vi } from "vite-plus/test";

import { createLabelUndo, isTextEntryTarget, isUndoKey } from "./labelUndo.ts";

describe("createLabelUndo", () => {
  const open = { id: "after" };

  it("gives Ctrl+Z the delete while nothing else has happened", () => {
    const labelUndo = createLabelUndo<object>();
    const undo = vi.fn();
    labelUndo.arm(undo, open);
    expect(labelUndo.take(open)).toBe(undo);
    // Once only.
    expect(labelUndo.take(open)).toBeNull();
  });

  it("gives Ctrl+Z back to editing once the open label has changed", () => {
    const labelUndo = createLabelUndo<object>();
    labelUndo.arm(vi.fn(), open);
    expect(labelUndo.take({ id: "after", edited: true })).toBeNull();
    expect(labelUndo.armed()).toBe(false);
  });

  it("runs once from the notice, and then not again from the keyboard", () => {
    const labelUndo = createLabelUndo<object>();
    const undo = vi.fn();
    labelUndo.arm(undo, open);
    labelUndo.run();
    labelUndo.run();
    expect(undo).toHaveBeenCalledTimes(1);
    expect(labelUndo.take(open)).toBeNull();
  });

  it("is replaced by a newer delete", () => {
    const labelUndo = createLabelUndo<object>();
    const first = vi.fn();
    const second = vi.fn();
    labelUndo.arm(first, open);
    labelUndo.arm(second, open);
    expect(labelUndo.take(open)).toBe(second);
  });
});

describe("isTextEntryTarget / isUndoKey", () => {
  it("leaves Ctrl+Z in a text field to the field", () => {
    expect(isTextEntryTarget({ tagName: "INPUT" } as unknown as EventTarget)).toBe(true);
    expect(isTextEntryTarget({ tagName: "DIV", isContentEditable: true } as never)).toBe(true);
    expect(isTextEntryTarget({ tagName: "BUTTON" } as never)).toBe(false);
    expect(isTextEntryTarget(null)).toBe(false);
  });

  it("is Ctrl or Cmd + Z, not redo", () => {
    const base = { ctrlKey: false, metaKey: false, shiftKey: false, altKey: false };
    expect(isUndoKey({ ...base, key: "z", ctrlKey: true })).toBe(true);
    expect(isUndoKey({ ...base, key: "Z", metaKey: true })).toBe(true);
    expect(isUndoKey({ ...base, key: "z", ctrlKey: true, shiftKey: true })).toBe(false);
    expect(isUndoKey({ ...base, key: "z" })).toBe(false);
  });
});
