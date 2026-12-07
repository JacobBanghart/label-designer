/**
 * Properties shared by a multi-selection, and editing them all at once.
 *
 * A property is offered only where every selected element has it: text
 * styling when all of them are text, stroke when all are shapes, fill when all
 * are rectangles or ellipses, rotation always. A value that differs across
 * the selection reads as "mixed" (null) until it is set, which sets it on all.
 */

import {
  isFilledShape,
  isShapeElement,
  isTextElement,
  type Element,
  type LabelDocument,
  type TextElement,
} from "../core/document.ts";

/** The one value every item has, or null when they differ (or there are none). */
export function sharedValue<T>(items: readonly T[], get: (item: T) => unknown): unknown {
  if (items.length === 0) return null;
  const first = get(items[0]!);
  return items.every((item) => Object.is(get(item), first)) ? first : null;
}

function shared<T, V>(items: readonly T[], get: (item: T) => V): V | null {
  return sharedValue(items, get) as V | null;
}

export interface SharedTextProps {
  fontFamily: string | null;
  fontSizePx: number | null;
  bold: boolean | null;
  italic: boolean | null;
  align: TextElement["align"] | null;
  verticalAlign: TextElement["verticalAlign"] | null;
}

export interface SharedProps {
  /** Rotation in degrees, or null when mixed. Every element has one. */
  rotation: number | null;
  /** Present only when every element is text. */
  text?: SharedTextProps;
  /** Present only when every element is a shape. */
  strokeWidthPx?: number | null;
  /** Present only when every element is a rectangle or ellipse. */
  filled?: boolean | null;
}

export function sharedProperties(elements: readonly Element[]): SharedProps {
  const props: SharedProps = { rotation: shared(elements, (el) => el.rotation) };
  if (elements.length === 0) return props;

  if (elements.every(isTextElement)) {
    const texts = elements as readonly TextElement[];
    props.text = {
      fontFamily: shared(texts, (el) => el.fontFamily),
      fontSizePx: shared(texts, (el) => el.fontSizePx),
      bold: shared(texts, (el) => el.bold),
      italic: shared(texts, (el) => el.italic),
      align: shared(texts, (el) => el.align),
      verticalAlign: shared(texts, (el) => el.verticalAlign),
    };
  }
  if (elements.every(isShapeElement)) {
    props.strokeWidthPx = shared(elements.filter(isShapeElement), (el) => el.strokeWidthPx);
  }
  if (elements.every(isFilledShape)) {
    props.filled = shared(elements.filter(isFilledShape), (el) => el.filled);
  }
  return props;
}

/** Keys any element may be given through a selection-wide edit. */
export type SharedPatch = Partial<
  Pick<
    TextElement,
    "fontFamily" | "fontSizePx" | "bold" | "italic" | "align" | "verticalAlign" | "rotation"
  > & { strokeWidthPx: number; filled: boolean }
>;

/**
 * `doc` with `patch` applied to each of `ids` -- each key only to the elements
 * that already have that property, so `{ strokeWidthPx }` never lands on text
 * and `{ filled }` never on a line. Returns `doc` itself when nothing changes.
 */
export function patchElements(
  doc: LabelDocument,
  ids: readonly string[],
  patch: SharedPatch,
): LabelDocument {
  let changed = false;
  const elements = doc.elements.map((el) => {
    if (!ids.includes(el.id)) return el;
    const applicable: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined || !(key in el)) continue;
      if (!Object.is((el as unknown as Record<string, unknown>)[key], value)) {
        applicable[key] = value;
      }
    }
    if (Object.keys(applicable).length === 0) return el;
    changed = true;
    return { ...el, ...applicable } as Element;
  });
  return changed ? { ...doc, elements } : doc;
}
