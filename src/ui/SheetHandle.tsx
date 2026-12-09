/**
 * The grab handle at the top of the phone's bottom sheet (see useBottomSheet).
 *
 * A real button: a tap raises the sheet a step (and from the top, back to a
 * peek), its arrow keys step it up and down, and its name says what a press
 * does. Dragging it moves the sheet with the finger. Hidden on wider layouts,
 * where the sidebar is a column beside the canvas.
 */

import { useT } from "../i18n/react.ts";
import { handleLabel } from "./bottomSheet.ts";
import type { BottomSheet } from "./useBottomSheet.ts";

export function SheetHandle({ sheet }: { sheet: BottomSheet }) {
  const t = useT();
  return (
    <button
      type="button"
      className="sheet-handle"
      aria-label={handleLabel(sheet.snap)}
      aria-keyshortcuts="ArrowUp ArrowDown"
      title={t("app.sheetHandle.title", { action: handleLabel(sheet.snap) })}
      {...sheet.handleProps}
    >
      <span aria-hidden="true" />
    </button>
  );
}
