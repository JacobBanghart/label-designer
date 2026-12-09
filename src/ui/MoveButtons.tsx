/**
 * A row's Move up / Move down pair, for touch (see reorderMoves.ts), and in
 * the label list for a mouse too, on hover (`onHover`).
 *
 * Out of the tab order: a keyboard has Alt+Up / Alt+Down on the row itself,
 * and the list keeps its single tab stop. Screen readers on a phone move by
 * swiping, which reaches them. After a move the button keeps focus, or hands
 * it to its partner when the row reached an end, so the next tap or swipe
 * carries on from where it was.
 */

import { useEffect, useRef } from "react";

import type { Moves } from "./reorderMoves.ts";
import { useT } from "../i18n/react.ts";

interface Props {
  /** The row's name, for the buttons' accessible names. */
  name: string;
  moves: Moves;
  onMove: (direction: "up" | "down") => void;
  /**
   * Shown only while the row is hovered or holds focus: a mouse's way to
   * reorder without dragging, out of the way the rest of the time.
   */
  onHover?: boolean;
}

export function MoveButtons({ name, moves, onMove, onHover = false }: Props) {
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
    <span className={onHover ? "move-buttons on-hover" : "move-buttons"}>
      <button
        ref={up}
        type="button"
        tabIndex={-1}
        aria-label={t("inspector.move.up", { name })}
        disabled={!moves.up}
        onClick={() => press("up")}
      >
        <span aria-hidden="true">↑</span>
      </button>
      <button
        ref={down}
        type="button"
        tabIndex={-1}
        aria-label={t("inspector.move.down", { name })}
        disabled={!moves.down}
        onClick={() => press("down")}
      >
        <span aria-hidden="true">↓</span>
      </button>
    </span>
  );
}
