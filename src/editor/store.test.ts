import { describe, expect, it } from "vite-plus/test";

import { canUndo, createHistory } from "./history.ts";
import { addElement, createDocument, createShapeElement, createTextElement } from "./operations.ts";
import { editorReducer, type EditorAction, type EditorState } from "./store.ts";

/** A document with three elements, all selected. */
function threeSelected(): EditorState {
  let doc = createDocument();
  doc = addElement(doc, createTextElement(doc));
  doc = addElement(doc, createShapeElement(doc, "rect"));
  doc = addElement(doc, createShapeElement(doc, "ellipse"));
  return {
    history: createHistory(doc),
    selectedIds: doc.elements.map((el) => el.id),
  };
}

function run(state: EditorState, ...actions: EditorAction[]): EditorState {
  return actions.reduce(editorReducer, state);
}

/*
 * Selection-wide edits used to dispatch once per element, so deleting three
 * elements took three presses of Ctrl+Z to bring back, and duplicating three
 * left only the last copy selected.
 */
describe("selection-wide edits", () => {
  it("deletes the whole selection as one undo step", () => {
    const start = threeSelected();
    const deleted = run(start, { type: "remove", ids: start.selectedIds });
    expect(deleted.history.present.elements).toEqual([]);
    expect(deleted.selectedIds).toEqual([]);

    const restored = run(deleted, { type: "undo" });
    expect(restored.history.present).toBe(start.history.present);
    expect(canUndo(restored.history)).toBe(false);
  });

  it("duplicates the whole selection as one undo step, selecting every copy", () => {
    const start = threeSelected();
    const duplicated = run(start, { type: "duplicate", ids: start.selectedIds });
    const elements = duplicated.history.present.elements;

    expect(elements).toHaveLength(6);
    expect(duplicated.selectedIds).toEqual(elements.slice(3).map((el) => el.id));
    // Copies keep the originals' paint order and kinds, offset from them.
    expect(elements.slice(3).map((el) => el.kind)).toEqual(
      elements.slice(0, 3).map((el) => el.kind),
    );
    expect(elements[3]!.x).toBe(elements[0]!.x + 16);

    expect(run(duplicated, { type: "undo" }).history.present).toBe(start.history.present);
  });

  it("nudges the whole selection as one undo step", () => {
    const start = threeSelected();
    const nudged = run(start, { type: "nudge", ids: start.selectedIds, dx: 10, dy: -1 });
    const before = start.history.present.elements;
    const after = nudged.history.present.elements;

    after.forEach((el, i) => {
      expect(el.x).toBe(before[i]!.x + 10);
      expect(el.y).toBe(before[i]!.y - 1);
    });
    expect(run(nudged, { type: "undo" }).history.present).toBe(start.history.present);
  });

  it("leaves unselected elements alone and ignores an empty selection", () => {
    const start = threeSelected();
    const [first, ...rest] = start.selectedIds;
    const deleted = run(start, { type: "remove", ids: [first!] });
    expect(deleted.history.present.elements.map((el) => el.id)).toEqual(rest);
    expect(deleted.selectedIds).toEqual(rest);

    expect(run(start, { type: "remove", ids: [] })).toBe(start);
    expect(run(start, { type: "duplicate", ids: [] })).toBe(start);
    expect(run(start, { type: "nudge", ids: [], dx: 1, dy: 0 })).toBe(start);
  });
});
