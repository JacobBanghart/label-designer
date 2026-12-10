/**
 * A row's Move up / Move down pair: on touch in the Layers list (see
 * reorderMoves.ts), and in the Labels list's Reorder mode for any pointer.
 *
 * Out of the tab order unless `tabbable`: a keyboard has Alt+Up / Alt+Down on
 * the row itself, and the list keeps its single tab stop. Screen readers on a
 * phone move by swiping, which reaches them. Reorder mode is a deliberate
 * choice to arrange, so there the buttons are tab stops. After a move the
 * button keeps focus, or hands it to its partner when the row reached an end,
 * so the next tap, swipe or Enter carries on from where it was.
 */

import { useEffect, useRef } from "react";

import type { Moves } from "./reorderMoves.ts";
import { useT } from "../i18n/react.ts";

interface Props {
  /** The row's name, for the buttons' accessible names. */
  name: string;
  moves: Moves;
  onMove: (direction: "up" | "down") => void;
  /** In the tab order (the Labels list's Reorder mode). */
  tabbable?: boolean;
}

export function MoveButtons({ name, moves, onMove, tabbable = false }: Props) {
  const up = useRef<HTMLButtonElement>(null);
  const down = useRef<HTMLButtonElement>(null);
  /** The button just pressed, which should still have focus after the move. */
  const pressed = useRef<"up" | "down" | null>(null);
  const t = useT();

  useEffect(() => {
    const which = pressed.current;
    if (!which) return;
    pressed.current = null;
    const own = which === "up" ? up.current : down.current;
    const other = which === "up" ? down.current : up.current;
    const target = own && !own.disabled ? own : other;
    if (target && document.activeElement !== target) target.focus({ preventScroll: true });
  });

  const press = (direction: "up" | "down") => {
    pressed.current = direction;
    onMove(direction);
  };

  // A list of one (or a filtered label list) has nowhere to move it: no pair
  // of dead buttons.
  if (!moves.up && !moves.down) return null;

  return (
    <span className="move-buttons">
      <button
        ref={up}
        type="button"
        tabIndex={tabbable ? 0 : -1}
        aria-label={t("inspector.move.up", { name })}
        disabled={!moves.up}
        onClick={() => press("up")}
      >
        <span aria-hidden="true">↑</span>
      </button>
      <button
        ref={down}
        type="button"
        tabIndex={tabbable ? 0 : -1}
        aria-label={t("inspector.move.down", { name })}
        disabled={!moves.down}
        onClick={() => press("down")}
      >
        <span aria-hidden="true">↓</span>
      </button>
    </span>
  );
}
