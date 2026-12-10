/**
 * The Labels list's Reorder mode (LibraryPanel.tsx): its header toggle, and
 * the control at the end of each row, which is delete while browsing and
 * Move up / Move down while reordering.
 *
 * Browsing is what the list is for most of the time, so its rows carry only
 * the label and its delete button: nothing appears on hover or focus, and no
 * row grows under the pointer. Drag and Alt+Up / Alt+Down still reorder at any
 * time; Reorder is the way that needs neither (WCAG 2.5.7), and the only way
 * on a phone. With a mouse the arrows stack in the delete button's own
 * column, so switching modes moves no text (app.css).
 */

import type { MouseEvent, KeyboardEvent, Ref } from "react";

import { useT } from "../i18n/react.ts";
import { MoveButtons } from "./MoveButtons.tsx";
import type { Moves } from "./reorderMoves.ts";

interface ToggleProps {
  reordering: boolean;
  onToggle: () => void;
  onKeyDown?: (event: KeyboardEvent<HTMLButtonElement>) => void;
  ref?: Ref<HTMLButtonElement>;
}

/** "Reorder", or "Done" while the mode is on. */
export function ReorderToggle({ reordering, onToggle, onKeyDown, ref }: ToggleProps) {
  const t = useT();
  return (
    <button
      ref={ref}
      type="button"
      className="reorder-toggle"
      aria-pressed={reordering}
      onClick={onToggle}
      onKeyDown={onKeyDown}
    >
      {/* Both words are laid out, one hidden, so the button keeps one width. */}
      <span className="reorder-toggle-text">
        <span className={reordering ? "off" : undefined}>{t("library.panel.reorder")}</span>
        <span className={reordering ? undefined : "off"}>{t("library.panel.reorderDone")}</span>
      </span>
    </button>
  );
}

interface RowEndProps {
  reordering: boolean;
  /** The label's name, for the buttons' accessible names. */
  name: string;
  moves: Moves;
  onMove: (direction: "up" | "down") => void;
  onDelete: (event: MouseEvent<HTMLButtonElement>) => void;
}

/** A row's last control: delete while browsing, Move up / Move down while reordering. */
export function LibraryRowEnd({ reordering, name, moves, onMove, onDelete }: RowEndProps) {
  const t = useT();
  if (reordering) return <MoveButtons name={name} moves={moves} onMove={onMove} tabbable />;
  return (
    <button
      type="button"
      className="remove"
      aria-label={t("library.panel.deleteNamed", { name })}
      title={t("library.panel.deleteTitle")}
      onClick={onDelete}
    >
      ×
    </button>
  );
}
