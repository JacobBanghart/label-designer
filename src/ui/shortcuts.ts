/**
 * Every keyboard shortcut and pointer modifier, in one list.
 *
 * Both the in-app shortcuts dialog and the keyboard table in docs/keyboard.md are this
 * list; a test fails when that doc drifts from it. Keys are written the way
 * docs/keyboard.md writes them, with each key in backticks, so the same string can
 * be rendered as <kbd> in the app and as code in Markdown.
 *
 * The English wording lives in the translation source (src/i18n/en/canvas.ts)
 * like every other message; translations keep the backticked key caps as
 * they are (shortcuts.test.ts checks).
 */

import { canvas } from "../i18n/en/canvas.ts";

export type ShortcutSection = "Edit" | "Select" | "Move & arrange" | "Tools" | "View & help";

/** The ids in src/i18n/en/canvas.ts: canvas.shortcut.<id>.keys and .action. */
export type ShortcutId = {
  [K in keyof typeof canvas]: K extends `canvas.shortcut.${infer Id}.keys` ? Id : never;
}[keyof typeof canvas];

export interface Shortcut {
  id: ShortcutId;
  /** English, as docs/keyboard.md writes it; the app shows the translation. */
  keys: string;
  action: string;
  section: ShortcutSection;
}

/** In display order. The wording lives in src/i18n/en/canvas.ts. */
const ENTRIES: readonly [ShortcutId, ShortcutSection][] = [
  ["undoRedo", "Edit"],
  ["save", "Edit"],
  ["copyCutPaste", "Edit"],
  ["pasteImport", "Edit"],
  ["duplicate", "Edit"],
  ["delete", "Edit"],
  ["editText", "Edit"],
  // A scroll that starts on the selected text resizes it; anywhere else it pans
  // (see wheelGesture.ts for why a scroll keeps the meaning it started with).
  ["scrollResize", "Edit"],
  ["tabSelect", "Select"],
  ["selectAll", "Select"],
  ["shiftClick", "Select"],
  ["deselect", "Select"],
  ["contextMenu", "Select"],
  ["nudge", "Move & arrange"],
  ["nudgeTen", "Move & arrange"],
  ["forwardBack", "Move & arrange"],
  ["suspendSnap", "Move & arrange"],
  ["rotateFree", "Move & arrange"],
  ["stretchImage", "Move & arrange"],
  ["resizeProportion", "Move & arrange"],
  ["reorderLabels", "Move & arrange"],
  ["reorderLayers", "Move & arrange"],
  ["selectTool", "Tools"],
  ["textTool", "Tools"],
  ["rectEllipse", "Tools"],
  ["lineArrow", "Tools"],
  ["pen", "Tools"],
  ["placeShape", "Tools"],
  ["scrollPan", "View & help"],
  ["shiftScroll", "View & help"],
  ["spacePan", "View & help"],
  ["dragPan", "View & help"],
  ["zoomPointer", "View & help"],
  ["zoomKeys", "View & help"],
  ["help", "View & help"],
];

export const SHORTCUTS: readonly Shortcut[] = ENTRIES.map(([id, section]) => ({
  id,
  keys: canvas[`canvas.shortcut.${id}.keys`],
  action: canvas[`canvas.shortcut.${id}.action`],
  section,
}));

/** Split a keys string into plain text and key names (the backticked parts). */
export function keyParts(keys: string): { text: string; key: boolean }[] {
  return keys
    .split("`")
    .map((text, index) => ({ text, key: index % 2 === 1 }))
    .filter((part) => part.text !== "");
}
