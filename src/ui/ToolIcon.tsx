/**
 * Icons for the toolbar's tool palette and Undo/Redo.
 *
 * At desktop widths the toolbar holds all of its controls in one row only if
 * the tools are icons, the way every drawing app shows them. The words stay
 * in the DOM beside each icon (see .tool-label in app.css): visually hidden on
 * desktop, where they are the buttons' accessible names and the tooltips say
 * the rest, and shown instead of the icons on a phone, whose tool row scrolls.
 */

export type ToolIconName =
  | "select"
  | "rect"
  | "ellipse"
  | "line"
  | "arrow"
  | "freehand"
  | "text"
  | "image"
  | "barcode"
  | "undo"
  | "redo"
  | "usb";

const PATHS: Record<ToolIconName, string> = {
  select: "M4 2.5v12l3.2-3.1 2.2 4.6 2-1-2.2-4.5h4.4z",
  rect: "M3 4h12v10H3z",
  ellipse: "M9 4c3.3 0 6 2.2 6 5s-2.7 5-6 5-6-2.2-6-5 2.7-5 6-5z",
  line: "M3.5 14.5l11-11",
  arrow: "M3.5 14.5l10-10M8 4h6v6",
  freehand: "M2.5 12c2-4 3.5-6 5-4.5s1 4.5 3 4.5 2.5-4 5-6",
  text: "M4 4.5V3h10v1.5M9 3v12M6.5 15h5",
  image: "M2.5 3.5h13v11h-13zM2.5 12l4-4 3.5 3.5 2-2 3.5 3.5M12 6.5h.01",
  barcode: "M3 3.5v11M5.5 3.5v11M7 3.5v11M9.5 3.5v11M12 3.5v11M13.5 3.5v11M15.5 3.5v11",
  undo: "M6.5 4.5L3 8l3.5 3.5M3.5 8H11a4 4 0 0 1 0 8H8",
  redo: "M11.5 4.5L15 8l-3.5 3.5M14.5 8H7a4 4 0 0 0 0 8h3",
  // A plug: connecting a printer.
  usb: "M6.5 2v4M11.5 2v4M4.5 6h9v3a4.5 4.5 0 0 1-9 0zM9 13.5V16",
};

export function ToolIcon({ name }: { name: ToolIconName }) {
  return (
    <svg
      className="tool-icon"
      width="18"
      height="18"
      viewBox="0 0 18 18"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d={PATHS[name]}
        fill={name === "select" ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth={name === "select" ? 1 : 1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
