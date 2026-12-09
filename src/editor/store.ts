/**
 * Editor state: the document, its history, and the current selection.
 *
 * Deliberately a small useReducer rather than a state library -- the whole
 * surface is one document plus a selected id.
 */

import { useEffect, useMemo, useReducer } from "react";

import type { Element, LabelDocument } from "../core/document.ts";
import {
  documentGeometry,
  type CustomLabelSize,
  type LabelSizeId,
  type Orientation,
} from "../core/label.ts";
import {
  amend,
  canRedo,
  canUndo,
  createHistory,
  push,
  redo,
  undo,
  type History,
} from "./history.ts";
import {
  addElement,
  createDocument,
  createShapeElement,
  createTextElement,
  documentDpi,
  nextId,
  removeElement,
  reorderElement,
  renameDocument,
  setLabelSize,
  setOrientation,
  setCustomLabelSize,
  setDocumentDpi,
  updateElement,
  type ShapeKind,
} from "./operations.ts";
import { refitAfterContentChange } from "./barcodeFit.ts";
import { bringOntoLabel, placeNew } from "./placement.ts";
import {
  alignElements,
  alignToLabel,
  distributeElements,
  type AlignEdge,
  type DistributeAxis,
} from "./align.ts";
import { patchElements, type SharedPatch } from "./selectionProps.ts";
import { moveElementTo, reorderElements } from "./arrange.ts";
import { placePaste } from "./clipboard.ts";

export interface EditorState {
  history: History<LabelDocument>;
  /** Paint order is irrelevant here; this is a set, kept as an array for React. */
  selectedIds: readonly string[];
  /**
   * True only straight after a transient update, so the next transient update
   * amends that same undo step. Anything else that touches history, and
   * beginGesture, clears it, so a new gesture's first update starts a step.
   */
  amendable?: boolean;
}

export type EditorAction =
  | { type: "load"; doc: LabelDocument }
  | { type: "addText" }
  | { type: "addShape"; kind: ShapeKind }
  /**
   * `name`, when given, renames the label in the same undo step: artwork from
   * a file names the untouched label it lands on (see ui/labelLifecycle.ts).
   */
  | { type: "addElement"; element: Element; name?: string }
  | { type: "update"; id: string; patch: Partial<Element>; transient?: boolean }
  | { type: "remove"; ids: readonly string[] }
  | { type: "reorder"; id: string; direction: "forward" | "backward" }
  | { type: "setSize"; sizeId: LabelSizeId }
  /**
   * Stock and printer resolution together, from the Custom size dialog: one
   * undo step. `size` is as it appears on screen (width x height now).
   */
  | { type: "setStock"; size: CustomLabelSize }
  /**
   * Follow the printer's resolution. Converts the whole undo history, not just
   * the label on screen, so undo never brings back one made for another printer.
   * Each snapshot goes to documentDpi: sheet stock stays at SHEET_DPI, as it
   * never prints on this printer.
   */
  | { type: "setDpi"; dpi: number }
  | { type: "setOrientation"; orientation: Orientation }
  // Transient like `update`: a rename burst (one per keystroke) is one undo
  // step when the field opens it with beginGesture.
  | { type: "rename"; name: string; transient?: boolean }
  | { type: "select"; id: string | null }
  | { type: "toggleSelect"; id: string }
  | { type: "selectMany"; ids: readonly string[] }
  | { type: "align"; edge: AlignEdge }
  | { type: "distribute"; axis: DistributeAxis }
  // Centre the selection on the label or snap it to the safe area's edge,
  // as a group; works for a single element too.
  | { type: "alignToLabel"; edge: AlignEdge }
  // One property set on every selected element that has it: one undo step,
  // and transient like `update` so typing a size is one step per focus.
  | { type: "patchSelection"; patch: SharedPatch; transient?: boolean }
  | { type: "clampIntoBounds"; ids: readonly string[] }
  // Selection-wide edits take every id at once so they are ONE undo step, not
  // one per element.
  | { type: "duplicate"; ids: readonly string[] }
  | { type: "nudge"; ids: readonly string[]; dx: number; dy: number }
  // Pasted elements are placed against the present document, so the offset
  // that keeps them off their originals is decided where the document is.
  | { type: "paste"; elements: readonly Element[] }
  | { type: "reorderMany"; ids: readonly string[]; direction: "forward" | "backward" }
  // Drag-to-reorder in the Layers list: straight to a paint index, one step.
  | { type: "moveTo"; id: string; index: number }
  // Swap in a whole new design (a template) as one undoable step, unlike load.
  | { type: "replace"; doc: LabelDocument }
  /**
   * Auto-height text boxes settle on the height of their text (see
   * useAutoHeight.ts). Not an edit of its own: it amends the present step, so
   * undo never stops on the unsettled box, and it leaves an open gesture open.
   */
  | { type: "settleTextHeights"; heights: readonly { id: string; heightPx: number }[] }
  | { type: "beginGesture" }
  | { type: "undo" }
  | { type: "redo" };

export function editorReducer(state: EditorState, action: EditorAction): EditorState {
  const next = reduce(state, action);
  const amendable =
    (action.type === "update" || action.type === "rename" || action.type === "patchSelection") &&
    action.transient
      ? true
      : action.type === "settleTextHeights"
        ? state.amendable
        : action.type === "beginGesture" || next.history !== state.history
          ? false
          : state.amendable;
  return next.amendable === amendable ? next : { ...next, amendable };
}

function reduce(state: EditorState, action: EditorAction): EditorState {
  const doc = state.history.present;

  switch (action.type) {
    case "load":
      return { history: createHistory(action.doc), selectedIds: [] };

    case "addText": {
      const element = placeNew(doc, createTextElement(doc));
      return {
        history: push(state.history, addElement(doc, element)),
        selectedIds: [element.id],
      };
    }

    case "addShape": {
      const element = placeNew(doc, createShapeElement(doc, action.kind));
      return {
        history: push(state.history, addElement(doc, element)),
        selectedIds: [element.id],
      };
    }

    // Used by drag-to-draw, which builds its own geometry from the gesture.
    case "addElement": {
      const added = addElement(doc, action.element);
      return {
        history: push(state.history, action.name ? renameDocument(added, action.name) : added),
        selectedIds: [action.element.id],
      };
    }

    case "update": {
      const next = refitBarcode(
        doc,
        updateElement(doc, action.id, fixTextHeight(doc, action.id, action.patch)),
        action,
      );
      // A transient update opens an undo step if none is open, and amends it
      // otherwise, so a drag collapses into a single entry (see beginGesture).
      return {
        ...state,
        history:
          action.transient && state.amendable
            ? amend(state.history, next)
            : push(state.history, next),
      };
    }

    case "remove": {
      if (action.ids.length === 0) return state;
      const next = action.ids.reduce(removeElement, doc);
      return {
        history: push(state.history, next),
        selectedIds: state.selectedIds.filter((id) => !action.ids.includes(id)),
      };
    }

    case "reorder":
      return {
        ...state,
        history: push(state.history, reorderElement(doc, action.id, action.direction)),
      };

    case "setSize":
      return { ...state, history: push(state.history, setLabelSize(doc, action.sizeId)) };

    case "setStock": {
      const next = setCustomLabelSize(doc, action.size);
      return { ...state, history: push(state.history, next) };
    }

    case "setDpi": {
      const { past, present, future } = state.history;
      const all = [...past, present, ...future];
      const target = (snapshot: LabelDocument) => documentDpi(snapshot, action.dpi);
      if (all.every((snapshot) => snapshot.dpi === target(snapshot))) return state;
      const convert = (snapshot: LabelDocument) => setDocumentDpi(snapshot, target(snapshot));
      return {
        ...state,
        history: {
          past: past.map(convert),
          present: convert(present),
          future: future.map(convert),
        },
      };
    }

    case "setOrientation":
      return { ...state, history: push(state.history, setOrientation(doc, action.orientation)) };

    case "rename": {
      const next = renameDocument(doc, action.name);
      return {
        ...state,
        history:
          action.transient && state.amendable
            ? amend(state.history, next)
            : push(state.history, next),
      };
    }

    case "select":
      return { ...state, selectedIds: action.id === null ? [] : [action.id] };

    case "toggleSelect":
      return {
        ...state,
        selectedIds: state.selectedIds.includes(action.id)
          ? state.selectedIds.filter((id) => id !== action.id)
          : [...state.selectedIds, action.id],
      };

    case "selectMany":
      return { ...state, selectedIds: action.ids };

    case "align":
      return {
        ...state,
        history: push(state.history, alignElements(doc, state.selectedIds, action.edge)),
      };

    case "alignToLabel":
      return {
        ...state,
        history: push(state.history, alignToLabel(doc, state.selectedIds, action.edge)),
      };

    case "patchSelection": {
      const next = patchElements(doc, state.selectedIds, action.patch);
      return {
        ...state,
        history:
          action.transient && state.amendable
            ? amend(state.history, next)
            : push(state.history, next),
      };
    }

    case "distribute":
      return {
        ...state,
        history: push(state.history, distributeElements(doc, state.selectedIds, action.axis)),
      };

    // Selects as well as moves: an element that was off-canvas is unreachable
    // by clicking, so leaving the selection untouched would strand the user.
    case "clampIntoBounds":
      // Back where each was last on the label, not just shoved to the edge.
      return {
        history: push(state.history, bringOntoLabel(doc, action.ids, state.history.past)),
        selectedIds: action.ids,
      };

    case "duplicate": {
      // In paint order, so the copies stack the way the originals do.
      const sources = doc.elements.filter((el) => action.ids.includes(el.id));
      if (sources.length === 0) return state;
      // Offset slightly so each copy is visibly distinct from its original.
      const copies = sources.map((source) => ({
        ...source,
        id: nextId(source.kind),
        x: source.x + 16,
        y: source.y + 16,
      }));
      // The copies become the selection, so Ctrl+D then drag moves all of them.
      return {
        history: push(state.history, copies.reduce(addElement, doc)),
        selectedIds: copies.map((copy) => copy.id),
      };
    }

    case "nudge": {
      let next = doc;
      for (const element of doc.elements) {
        if (!action.ids.includes(element.id)) continue;
        next = updateElement(next, element.id, {
          x: element.x + action.dx,
          y: element.y + action.dy,
        });
      }
      if (next === doc) return state;
      return { ...state, history: push(state.history, next) };
    }

    case "paste": {
      if (action.elements.length === 0) return state;
      const copies = placePaste(doc, action.elements);
      return {
        history: push(state.history, copies.reduce(addElement, doc)),
        selectedIds: copies.map((copy) => copy.id),
      };
    }

    case "reorderMany":
      return {
        ...state,
        history: push(state.history, reorderElements(doc, action.ids, action.direction)),
      };

    case "moveTo":
      return {
        ...state,
        history: push(state.history, moveElementTo(doc, action.id, action.index)),
      };

    case "replace":
      return { history: push(state.history, action.doc), selectedIds: [] };

    /*
     * Marks the start of a gesture: its first transient update opens a new undo
     * step and the rest amend it.
     *
     * This used to push the current document, but push() ignores a state
     * identical to the present -- so it did nothing, and the gesture's updates
     * amended the PREVIOUS step. One Undo after a drag then also reverted
     * whatever was done before the drag.
     */
    case "beginGesture":
      return { ...state, amendable: false };

    case "settleTextHeights": {
      const heights = new Map(action.heights.map((h) => [h.id, h.heightPx]));
      let changed = false;
      const elements = doc.elements.map((el) => {
        const heightPx = heights.get(el.id);
        if (el.kind !== "text" || heightPx === undefined || el.heightPx === heightPx) return el;
        changed = true;
        return growFromTop(el, heightPx);
      });
      return changed ? { ...state, history: amend(state.history, { ...doc, elements }) } : state;
    }

    case "undo": {
      const history = undo(state.history);
      return { history, selectedIds: stillPresent(history.present, state.selectedIds) };
    }

    case "redo": {
      const history = redo(state.history);
      return { history, selectedIds: stillPresent(history.present, state.selectedIds) };
    }
  }
}

/**
 * `el` with a new height, its top edge held where it is -- as the print grows
 * an auto-height box -- even when rotated, where the model's centre pivot
 * would otherwise swing the whole box.
 */
export function growFromTop<T extends Element>(el: T, heightPx: number): T {
  const grow = (heightPx - el.heightPx) / 2;
  const radians = (el.rotation * Math.PI) / 180;
  // The centre moves half the growth along the box's own downward axis.
  const centreX = el.x + el.widthPx / 2 - Math.sin(radians) * grow;
  const centreY = el.y + el.heightPx / 2 + Math.cos(radians) * grow;
  return {
    ...el,
    heightPx,
    x: el.rotation === 0 ? el.x : Math.round(centreX - el.widthPx / 2),
    y: el.rotation === 0 ? el.y : Math.round(centreY - heightPx / 2),
  };
}

/** Drop selected ids that no longer exist after a history jump. */
function stillPresent(doc: LabelDocument, ids: readonly string[]): readonly string[] {
  return ids.filter((id) => doc.elements.some((el) => el.id === id));
}

export function useEditor(initial?: LabelDocument) {
  const [state, dispatch] = useReducer(editorReducer, undefined, () => ({
    history: createHistory(initial ?? createDocument()),
    selectedIds: [],
  }));

  const doc = state.history.present;

  const selectedIds = state.selectedIds;

  const selectedElements = useMemo(
    () => doc.elements.filter((el) => selectedIds.includes(el.id)),
    [doc, selectedIds],
  );

  /** The single selected element, or null when zero or many are selected. */
  const selected = selectedElements.length === 1 ? selectedElements[0]! : null;

  /**
   * Keyboard shortcuts.
   *
   * All of them defer to form fields: while the caret is in a text box the
   * browser's own editing behaviour must win, or typing "d" in a label would
   * duplicate an element and Backspace would delete one.
   */
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (target?.isContentEditable) return;

      const key = event.key.toLowerCase();
      const modified = event.metaKey || event.ctrlKey;

      if (modified) {
        if (key === "z") {
          event.preventDefault();
          dispatch({ type: event.shiftKey ? "redo" : "undo" });
        } else if (key === "y") {
          event.preventDefault();
          dispatch({ type: "redo" });
        } else if (key === "a") {
          event.preventDefault();
          dispatch({ type: "selectMany", ids: doc.elements.map((el) => el.id) });
        } else if (key === "d" && selectedIds.length > 0) {
          event.preventDefault();
          dispatch({ type: "duplicate", ids: selectedIds });
        }
        return;
      }

      if (key === "escape") {
        dispatch({ type: "select", id: null });
        return;
      }

      if (selectedIds.length === 0) return;

      if (key === "delete" || key === "backspace") {
        event.preventDefault();
        dispatch({ type: "remove", ids: selectedIds });
        return;
      }

      // Arrow keys nudge by one device pixel; Shift jumps by ten.
      const step = event.shiftKey ? 10 : 1;
      const deltas: Record<string, [number, number]> = {
        arrowleft: [-step, 0],
        arrowright: [step, 0],
        arrowup: [0, -step],
        arrowdown: [0, step],
      };
      const delta = deltas[key];
      if (delta) {
        event.preventDefault();
        dispatch({ type: "nudge", ids: selectedIds, dx: delta[0], dy: delta[1] });
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedIds, doc.elements]);

  return {
    doc,
    selected,
    selectedElements,
    selectedIds,
    dispatch,
    canUndo: canUndo(state.history),
    canRedo: canRedo(state.history),
    /** For telling an undo or redo apart from a new step (changeAnnouncement.ts). */
    history: state.history,
  };
}

/**
 * Setting an auto-height text box's height -- dragging a handle, typing it --
 * asks for that height, so the box becomes a fixed one, as in design tools.
 * Otherwise the next settle would undo the resize.
 */
function fixTextHeight(doc: LabelDocument, id: string, patch: Partial<Element>): Partial<Element> {
  if (!("heightPx" in patch) || "autoHeight" in patch) return patch;
  const el = doc.elements.find((e) => e.id === id);
  if (el?.kind !== "text" || !el.autoHeight || el.heightPx === patch.heightPx) return patch;
  return { ...patch, autoHeight: false } as Partial<Element>;
}

/** Fields of a barcode that change what it encodes, and so how long it is. */
const BARCODE_CONTENT = ["value", "symbology", "ecc"] as const;

/**
 * A barcode whose content changed keeps its box equal to the symbol (see
 * barcodeFit.ts). Not when the same update sets the box itself: that size is
 * the one asked for.
 */
function refitBarcode(
  before: LabelDocument,
  after: LabelDocument,
  action: { id: string; patch: Partial<Element> },
): LabelDocument {
  const patch = action.patch as Record<string, unknown>;
  if (!BARCODE_CONTENT.some((key) => key in patch)) return after;
  if ("widthPx" in patch || "heightPx" in patch) return after;
  const old = before.elements.find((el) => el.id === action.id);
  const changed = after.elements.find((el) => el.id === action.id);
  if (old?.kind !== "barcode" || changed?.kind !== "barcode") return after;
  const fitted = refitAfterContentChange(old, changed, documentGeometry(after));
  if (fitted === changed) return after;
  return {
    ...after,
    elements: after.elements.map((el) => (el.id === action.id ? fitted : el)),
  };
}
