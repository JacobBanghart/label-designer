/**
 * Every keyboard shortcut and pointer modifier, in one list.
 *
 * Both the in-app shortcuts dialog and the README's keyboard table are this
 * list; a test fails when the README drifts from it. Keys are written the way
 * the README writes them, with each key in backticks, so the same string can
 * be rendered as <kbd> in the app and as code in Markdown.
 */

export type ShortcutSection = "Edit" | "Select" | "Move & arrange" | "Tools" | "View & help";

export interface Shortcut {
  keys: string;
  action: string;
  section: ShortcutSection;
}

export const SHORTCUTS: readonly Shortcut[] = [
  { keys: "`Ctrl/Cmd+Z` / `Ctrl/Cmd+Shift+Z`", action: "Undo / redo", section: "Edit" },
  {
    keys: "`Ctrl/Cmd+S`",
    action: "Save now (it also saves as you go)",
    section: "Edit",
  },
  {
    keys: "`Ctrl/Cmd+C` / `Ctrl/Cmd+X` / `Ctrl/Cmd+V`",
    action: "Copy / cut / paste elements",
    section: "Edit",
  },
  { keys: "`Ctrl/Cmd+V` with an image or PDF copied", action: "Import it", section: "Edit" },
  { keys: "`Ctrl/Cmd+D`", action: "Duplicate selection", section: "Edit" },
  { keys: "`Delete` / `Backspace`", action: "Delete selection", section: "Edit" },
  { keys: "`Enter` on the canvas", action: "Edit the selected text", section: "Edit" },
  // A scroll that starts on the selected text resizes it; anywhere else it pans
  // (see wheelGesture.ts for why a scroll keeps the meaning it started with).
  { keys: "Scroll over selected text", action: "Resize the type", section: "Edit" },
  {
    keys: "`Tab` / `Shift+Tab` on the canvas",
    action: "Select the next / previous element",
    section: "Select",
  },
  { keys: "`Ctrl/Cmd+A`", action: "Select all", section: "Select" },
  { keys: "`Shift`+click", action: "Add/remove from selection", section: "Select" },
  { keys: "`Escape`", action: "Deselect", section: "Select" },
  {
    keys: "Right-click, `Shift+F10` or `Menu`",
    action: "Commands for the selection",
    section: "Select",
  },
  { keys: "Arrow keys", action: "Nudge by one device pixel", section: "Move & arrange" },
  { keys: "`Shift` + arrows", action: "Nudge by ten", section: "Move & arrange" },
  {
    keys: "`Ctrl/Cmd+]` / `Ctrl/Cmd+[`",
    action: "Bring forward / send back",
    section: "Move & arrange",
  },
  { keys: "Hold `Alt` while dragging", action: "Suspend snapping", section: "Move & arrange" },
  {
    keys: "Hold `Shift` while rotating",
    action: "Rotate freely, without 15° steps",
    section: "Move & arrange",
  },
  {
    keys: "Hold `Shift` while resizing an image",
    action: "Stretch it out of proportion",
    section: "Move & arrange",
  },
  {
    keys: "Hold `Shift` on a shape or text corner",
    action: "Resize it in proportion",
    section: "Move & arrange",
  },
  {
    keys: "`Alt+↑` / `Alt+↓` on a saved label",
    action: "Reorder the label list",
    section: "Move & arrange",
  },
  {
    keys: "`Alt+↑` / `Alt+↓` in Layers",
    action: "Bring forward / send back",
    section: "Move & arrange",
  },
  { keys: "`V`", action: "Select/move tool", section: "Tools" },
  { keys: "`T`", action: "Add text and type it", section: "Tools" },
  { keys: "`R` / `O`", action: "Rectangle / ellipse", section: "Tools" },
  { keys: "`L` / `A`", action: "Line / arrow", section: "Tools" },
  { keys: "`P`", action: "Freehand pen", section: "Tools" },
  {
    keys: "Click, or `Enter`, with a shape tool",
    action: "Place a shape without dragging",
    section: "Tools",
  },
  { keys: "Scroll anywhere but selected text", action: "Pan the view", section: "View & help" },
  { keys: "`Shift`+scroll", action: "Pan sideways", section: "View & help" },
  { keys: "Hold `Space` and drag", action: "Pan the view", section: "View & help" },
  { keys: "Right- or middle-drag", action: "Pan the view", section: "View & help" },
  { keys: "`Ctrl/Cmd`+scroll, or pinch", action: "Zoom at the pointer", section: "View & help" },
  {
    keys: "`Ctrl/Cmd++` / `Ctrl/Cmd+-` / `Ctrl/Cmd+0`",
    action: "Zoom in / out / fit",
    section: "View & help",
  },
  { keys: "`?`", action: "Show these shortcuts", section: "View & help" },
];

/** Split a keys string into plain text and key names (the backticked parts). */
export function keyParts(keys: string): { text: string; key: boolean }[] {
  return keys
    .split("`")
    .map((text, index) => ({ text, key: index % 2 === 1 }))
    .filter((part) => part.text !== "");
}
