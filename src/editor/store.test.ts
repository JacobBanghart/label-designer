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

/*
 * beginGesture used to push the present document, which push() ignores as
 * identical -- so a drag amended the PREVIOUS undo step, and one Undo after a
 * drag also reverted whatever came before it.
 */
describe("gestures", () => {
  function withText(): { state: EditorState; id: string } {
    const doc = createDocument();
    const text = createTextElement(doc);
    const state = run(
      { history: createHistory(doc), selectedIds: [] },
      { type: "addElement", element: text },
    );
    return { state, id: text.id };
  }

  const x = (state: EditorState, id: string) =>
    state.history.present.elements.find((el) => el.id === id)!.x;

  it("makes a drag its own undo step, separate from the edit before it", () => {
    const { state, id } = withText();
    const moved = run(state, { type: "update", id, patch: { x: 100 } });

    const dragged = run(
      moved,
      { type: "beginGesture" },
      { type: "update", id, patch: { x: 110 }, transient: true },
      { type: "update", id, patch: { x: 120 }, transient: true },
      { type: "update", id, patch: { x: 130 }, transient: true },
    );
    expect(x(dragged, id)).toBe(130);

    const undone = run(dragged, { type: "undo" });
    expect(x(undone, id)).toBe(100);
    expect(x(run(undone, { type: "undo" }), id)).not.toBe(100);
  });

  it("gives two drags in a row two undo steps", () => {
    const { state, id } = withText();
    const twice = run(
      state,
      { type: "beginGesture" },
      { type: "update", id, patch: { x: 50 }, transient: true },
      { type: "beginGesture" },
      { type: "update", id, patch: { x: 60 }, transient: true },
    );
    expect(x(run(twice, { type: "undo" }), id)).toBe(50);
  });

  it("collapses a multi-node transform, one update per node, into one step", () => {
    const start = threeSelected();
    const [a, b] = start.selectedIds as [string, string];
    const transformed = run(
      start,
      { type: "beginGesture" },
      { type: "beginGesture" },
      { type: "update", id: a, patch: { x: 1 }, transient: true },
      { type: "update", id: b, patch: { x: 2 }, transient: true },
    );
    expect(run(transformed, { type: "undo" }).history.present).toBe(start.history.present);
  });

  it("does not let a gesture that changed nothing add an undo step", () => {
    const { state } = withText();
    const after = run(state, { type: "beginGesture" });
    expect(after.history).toBe(state.history);
  });
});

describe("clipboard, arrange and templates", () => {
  it("pastes copies as one undo step, offset from their originals and selected", () => {
    const start = threeSelected();
    const originals = start.history.present.elements;
    const pasted = run(start, { type: "paste", elements: originals });
    const elements = pasted.history.present.elements;

    expect(elements).toHaveLength(6);
    expect(pasted.selectedIds).toEqual(elements.slice(3).map((el) => el.id));
    expect(elements[3]!.x).toBe(originals[0]!.x + 16);
    expect(run(pasted, { type: "undo" }).history.present).toBe(start.history.present);
  });

  it("cut is a removal, and pastes back where it was", () => {
    const start = threeSelected();
    const [first] = start.history.present.elements;
    const cut = run(start, { type: "remove", ids: [first!.id] });
    const pasted = run(cut, { type: "paste", elements: [first!] });
    expect(pasted.history.present.elements.at(-1)).toMatchObject({ x: first!.x, y: first!.y });
  });

  it("reorders a whole selection as one undo step", () => {
    const start = threeSelected();
    const [a, b] = start.history.present.elements;
    const moved = run(start, { type: "reorderMany", ids: [a!.id, b!.id], direction: "forward" });
    expect(moved.history.present.elements.map((el) => el.id).slice(1)).toEqual([a!.id, b!.id]);
    expect(run(moved, { type: "undo" }).history.present).toBe(start.history.present);
  });

  it("moves one element to a paint index as one undo step, keeping the selection", () => {
    const start = threeSelected();
    const [a, b, c] = start.history.present.elements;
    const moved = run(start, { type: "moveTo", id: a!.id, index: 2 });
    expect(moved.history.present.elements.map((el) => el.id)).toEqual([b!.id, c!.id, a!.id]);
    expect(moved.selectedIds).toEqual(start.selectedIds);
    expect(run(moved, { type: "undo" }).history.present).toBe(start.history.present);
    expect(run(start, { type: "moveTo", id: a!.id, index: 0 }).history).toBe(start.history);
  });

  it("replaces the document as an undoable step, clearing the selection", () => {
    const start = threeSelected();
    const next = { ...createDocument("2x1"), id: start.history.present.id };
    const replaced = run(start, { type: "replace", doc: next });
    expect(replaced.history.present).toBe(next);
    expect(replaced.selectedIds).toEqual([]);
    expect(run(replaced, { type: "undo" }).history.present).toBe(start.history.present);
  });
});

/*
 * Typing a name made one undo step per character: "Shipping" took eight
 * presses of Undo to take back.
 */
describe("renaming", () => {
  it("names the label and adds the element as one undo step", () => {
    const doc = createDocument();
    const start: EditorState = { history: createHistory(doc), selectedIds: [] };
    const element = createTextElement(doc);
    const added = run(start, { type: "addElement", element, name: "etsy-order-1234" });
    expect(added.history.present.name).toBe("etsy-order-1234");
    expect(added.history.present.elements.map((el) => el.id)).toEqual([element.id]);
    expect(added.selectedIds).toEqual([element.id]);
    expect(run(added, { type: "undo" }).history.present).toBe(doc);
  });

  const name = (state: EditorState) => state.history.present.name;
  const typing = (word: string): EditorAction[] => [
    { type: "beginGesture" },
    ...Array.from(
      { length: word.length },
      (_, i): EditorAction => ({
        type: "rename",
        name: word.slice(0, i + 1),
        transient: true,
      }),
    ),
  ];

  it("makes one typing burst one undo step", () => {
    const start = threeSelected();
    const renamed = run(start, ...typing("Shipping"));
    expect(name(renamed)).toBe("Shipping");

    const undone = run(renamed, { type: "undo" });
    expect(name(undone)).toBe(name(start));
    expect(canUndo(undone.history)).toBe(false);
    expect(name(run(undone, { type: "redo" }))).toBe("Shipping");
  });

  it("keeps two separate visits to the field as two steps", () => {
    const start = threeSelected();
    const twice = run(start, ...typing("Bins"), ...typing("Bins 2"));
    expect(name(run(twice, { type: "undo" }))).toBe("Bins");
  });

  it("does not fold a rename into the drag before it", () => {
    const start = threeSelected();
    const id = start.selectedIds[0]!;
    const after = run(
      start,
      { type: "beginGesture" },
      { type: "update", id, patch: { x: 77 }, transient: true },
      ...typing("Moved"),
    );
    const undone = run(after, { type: "undo" });
    expect(name(undone)).toBe(name(start));
    expect(undone.history.present.elements.find((el) => el.id === id)!.x).toBe(77);
  });

  it("still makes a plain rename its own step", () => {
    const start = threeSelected();
    const renamed = run(start, { type: "rename", name: "A" }, { type: "rename", name: "AB" });
    expect(name(run(renamed, { type: "undo" }))).toBe("A");
  });
});

describe("patchSelection", () => {
  it("sets rotation on every selected element as one undo step", () => {
    const start = threeSelected();
    const rotated = run(start, { type: "patchSelection", patch: { rotation: 90 } });
    expect(rotated.history.present.elements.map((el) => el.rotation)).toEqual([90, 90, 90]);
    expect(run(rotated, { type: "undo" }).history.present).toBe(start.history.present);
  });

  it("applies a key only to the elements that have it", () => {
    const start = threeSelected();
    const patched = run(start, { type: "patchSelection", patch: { strokeWidthPx: 7 } });
    const [text, rect, ellipse] = patched.history.present.elements;
    expect("strokeWidthPx" in text!).toBe(false);
    expect(rect).toMatchObject({ strokeWidthPx: 7 });
    expect(ellipse).toMatchObject({ strokeWidthPx: 7 });
  });

  it("collapses a burst of transient edits in one focus into one step", () => {
    const start = threeSelected();
    const typed = run(
      start,
      { type: "beginGesture" },
      { type: "patchSelection", patch: { rotation: 1 }, transient: true },
      { type: "patchSelection", patch: { rotation: 15 }, transient: true },
    );
    expect(typed.history.present.elements[0]!.rotation).toBe(15);
    expect(run(typed, { type: "undo" }).history.present).toBe(start.history.present);
  });

  it("adds no undo step when nothing changes", () => {
    const start = threeSelected();
    const same = run(start, { type: "patchSelection", patch: { rotation: 0 } });
    expect(same.history).toBe(start.history);
  });
});

describe("alignToLabel", () => {
  it("centres a single selected element as one undo step", () => {
    let doc = createDocument();
    doc = addElement(doc, { ...createTextElement(doc), x: 3 });
    const start: EditorState = { history: createHistory(doc), selectedIds: [doc.elements[0]!.id] };
    const centred = run(start, { type: "alignToLabel", edge: "centreX" });
    expect(centred.history.present).not.toBe(doc);
    expect(run(centred, { type: "undo" }).history.present).toBe(doc);
  });
});

describe("auto-height text", () => {
  function withText(): EditorState {
    const doc = createDocument();
    const text = createTextElement(doc);
    return { history: createHistory(addElement(doc, text)), selectedIds: [text.id] };
  }

  it("new text is auto height", () => {
    expect(createTextElement(createDocument()).autoHeight).toBe(true);
  });

  it("settling a height amends the present step: undo never stops on the unsettled box", () => {
    const start = withText();
    const id = start.selectedIds[0]!;
    const typed = run(start, { type: "update", id, patch: { text: "a\nb\nc" } });
    const settled = run(typed, { type: "settleTextHeights", heights: [{ id, heightPx: 300 }] });
    expect(settled.history.present.elements[0]!.heightPx).toBe(300);
    expect(settled.history.past).toBe(typed.history.past);
    const undone = run(settled, { type: "undo" });
    expect(undone.history.present).toBe(start.history.present);
  });

  it("settling leaves an open gesture open, so a drag stays one undo step", () => {
    const start = withText();
    const id = start.selectedIds[0]!;
    const state = run(
      start,
      { type: "beginGesture" },
      { type: "update", id, patch: { fontSizePx: 80 }, transient: true },
      { type: "settleTextHeights", heights: [{ id, heightPx: 96 }] },
      { type: "update", id, patch: { fontSizePx: 90 }, transient: true },
    );
    expect(state.history.past).toHaveLength(start.history.past.length + 1);
  });

  it("a settle that changes nothing is a no-op", () => {
    const start = withText();
    const id = start.selectedIds[0]!;
    const heightPx = start.history.present.elements[0]!.heightPx;
    expect(run(start, { type: "settleTextHeights", heights: [{ id, heightPx }] })).toBe(start);
  });

  it("a rotated box grows from its top edge, not its centre", () => {
    const start = withText();
    const id = start.selectedIds[0]!;
    const rotated = run(start, { type: "update", id, patch: { rotation: 90 } });
    const before = rotated.history.present.elements[0]!;
    const grown = run(rotated, { type: "settleTextHeights", heights: [{ id, heightPx: 200 }] })
      .history.present.elements[0]!;
    // Turned 90° clockwise, the box's top edge is on the right: it holds still
    // and the box grows to the left.
    const right = (el: typeof before) => el.x + el.widthPx / 2 + el.heightPx / 2;
    expect(Math.abs(right(grown) - right(before))).toBeLessThanOrEqual(1);
  });

  it("setting the height by hand makes it a fixed box", () => {
    const start = withText();
    const id = start.selectedIds[0]!;
    const resized = run(start, { type: "update", id, patch: { heightPx: 400 } });
    expect(resized.history.present.elements[0]).toMatchObject({ heightPx: 400, autoHeight: false });
    // A resize that keeps the height (a width-only drag) leaves it auto.
    const el = start.history.present.elements[0]!;
    const wider = run(start, {
      type: "update",
      id,
      patch: { widthPx: 900, heightPx: el.heightPx },
    });
    expect(wider.history.present.elements[0]).toMatchObject({ autoHeight: true });
  });
});
