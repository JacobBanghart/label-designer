import { describe, expect, it } from "vite-plus/test";

import type { LabelDocument } from "../core/document.ts";
import { describeChange, historyMove, type EditorSnapshot } from "./changeAnnouncement.ts";
import { createHistory, push, redo, undo } from "./history.ts";
import { createDocument, createShapeElement, createTextElement } from "./operations.ts";

function docWith(...texts: string[]): LabelDocument {
  const doc = createDocument();
  return {
    ...doc,
    elements: texts.map((text, i) => ({ ...createTextElement(doc, text), id: `t${i}` })),
  };
}

const snap = (history: EditorSnapshot["history"], selectedIds: string[] = []): EditorSnapshot => ({
  history,
  selectedIds,
});

describe("describeChange", () => {
  const two = docWith("Widget", "Gadget");
  const one = { ...two, elements: [two.elements[1]!] };

  it("says what was deleted", () => {
    const before = createHistory(two);
    const after = push(before, one);
    expect(describeChange(snap(before, ["t0"]), snap(after))).toBe("Deleted Text 'Widget'");
  });

  it("counts a deleted selection of several", () => {
    const before = createHistory(two);
    const after = push(before, { ...two, elements: [] });
    expect(describeChange(snap(before, ["t0", "t1"]), snap(after))).toBe("Deleted 2 elements");
  });

  it("does not call elements that were not selected deleted (a template replacing the label)", () => {
    const before = createHistory(two);
    const after = push(before, { ...two, elements: [createShapeElement(two, "rect")] });
    expect(describeChange(snap(before, ["t0"]), snap(after))).toBeNull();
  });

  it("says an undo brought an element back, and a redo took it again", () => {
    const deleted = push(createHistory(two), one);
    const undone = undo(deleted);
    expect(describeChange(snap(deleted), snap(undone))).toBe("Undone: Text 'Widget' restored");
    expect(describeChange(snap(undone), snap(redo(undone)))).toBe("Redone: Text 'Widget' removed");
  });

  it("says just Undone or Redone for an edit", () => {
    const moved = { ...two, elements: [{ ...two.elements[0]!, x: 99 }, two.elements[1]!] };
    const edited = push(createHistory(two), moved);
    const undone = undo(edited);
    expect(describeChange(snap(edited), snap(undone))).toBe("Undone");
    expect(describeChange(snap(undone), snap(redo(undone)))).toBe("Redone");
  });

  it("stays quiet for edits, and for another label opening", () => {
    const history = createHistory(two);
    const typed = push(history, {
      ...two,
      elements: [{ ...two.elements[0]!, rotation: 90 }, two.elements[1]!],
    });
    expect(describeChange(snap(history, ["t0"]), snap(typed, ["t0"]))).toBeNull();
    const other = createHistory({ ...createDocument(), elements: [] });
    expect(describeChange(snap(history, ["t0"]), snap(other))).toBeNull();
  });
});

describe("historyMove", () => {
  it("tells an undo and a redo from a new step", () => {
    const a = createHistory(docWith("a"));
    const b = push(a, docWith("b"));
    expect(historyMove(a, b)).toBeNull();
    expect(historyMove(b, undo(b))).toBe("undo");
    expect(historyMove(undo(b), redo(undo(b)))).toBe("redo");
  });
});
