/**
 * Copying elements between and within labels.
 *
 * The in-app clipboard is the primary store: it always works, needs no
 * permission, and survives switching labels. The same elements also go onto
 * the system clipboard as JSON text, so a copy in one browser tab pastes in
 * another. Anything read back from the system clipboard is untrusted and is
 * validated before it can reach a document.
 */

import type { Element, LabelDocument } from "../core/document.ts";
import { migrate } from "../storage/local.ts";
import { nextId } from "./operations.ts";

/** Marks clipboard text as ours, so arbitrary pasted JSON is never mistaken for elements. */
const CLIP_TAG = "label-designer/elements";

/** Offset between a pasted copy and an element already in its place, in device px. */
export const PASTE_OFFSET_PX = 16;

const KINDS: readonly string[] = [
  "text",
  "rect",
  "ellipse",
  "line",
  "arrow",
  "freehand",
  "image",
  "barcode",
];

let inAppClip: readonly Element[] | null = null;

export function setClipboard(elements: readonly Element[]): void {
  inAppClip = elements.length ? elements : null;
}

export function getClipboard(): readonly Element[] | null {
  return inAppClip;
}

export function serializeClip(elements: readonly Element[]): string {
  return JSON.stringify({ type: CLIP_TAG, version: 1, elements });
}

function isElementLike(value: unknown): boolean {
  if (typeof value !== "object" || value === null) return false;
  const el = value as Record<string, unknown>;
  return (
    typeof el.id === "string" &&
    typeof el.kind === "string" &&
    KINDS.includes(el.kind) &&
    ["x", "y", "widthPx", "heightPx", "rotation"].every(
      (key) => typeof el[key] === "number" && Number.isFinite(el[key]),
    )
  );
}

/** Elements from clipboard text we wrote, or null for anything else. */
export function parseClip(text: string): Element[] | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof raw !== "object" || raw === null) return null;
  const clip = raw as { type?: unknown; elements?: unknown };
  if (clip.type !== CLIP_TAG || !Array.isArray(clip.elements)) return null;
  if (clip.elements.length === 0 || !clip.elements.every(isElementLike)) return null;
  // Through the same migration as a loaded file, so an older build's copy
  // pastes with the fields this build expects.
  const doc = migrate({ id: "clip", elements: clip.elements });
  return doc ? [...doc.elements] : null;
}

function samePlace(a: Element, b: Element): boolean {
  return (
    a.kind === b.kind &&
    a.x === b.x &&
    a.y === b.y &&
    a.widthPx === b.widthPx &&
    a.heightPx === b.heightPx
  );
}

/**
 * Copies of `elements` ready to add to `doc`: fresh ids, and shifted down and
 * right just far enough that none sits exactly on an existing element.
 *
 * So a paste into the label it was copied from lands visibly offset, each
 * further paste steps on again, and a paste into a different label keeps the
 * original position -- which is usually where it belongs.
 */
export function placePaste(doc: LabelDocument, elements: readonly Element[]): Element[] {
  for (let step = 0; ; step++) {
    const offset = step * PASTE_OFFSET_PX;
    const moved = elements.map((el) => ({ ...el, x: el.x + offset, y: el.y + offset }));
    const collides = moved.some((el) => doc.elements.some((existing) => samePlace(el, existing)));
    // Bounded by the document: each step can collide with at most every element once.
    if (!collides || step > doc.elements.length) {
      return moved.map((el) => ({ ...el, id: nextId(el.kind) }) as Element);
    }
  }
}
