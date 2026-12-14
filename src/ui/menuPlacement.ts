/**
 * Where a dropdown menu goes on screen.
 *
 * Menus were placed with CSS alone, right-aligned under their button. On a
 * phone the Export button sits near the left edge, so a right-aligned 220px
 * menu hung 130px off the screen. A menu inside a horizontally scrolling row is
 * also clipped by that row. Placing it in viewport coordinates (position:
 * fixed) and clamping it to the viewport fixes both.
 */

export interface Rect {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface MenuPlacement {
  left: number;
  top: number;
  /** Room available, so a tall menu scrolls rather than running off screen. */
  maxHeight: number;
}

/** Gap between the button and the menu. */
const GAP_PX = 4;

/**
 * `minBelow` is how much room below is enough to open downward and scroll,
 * rather than flip above. By default a menu flips whenever it does not fit
 * below and there is more room above: right for a short menu at the pointer.
 * A long list (the font picker) flipped up over the toolbar from mid-panel;
 * with a `minBelow` it opens downward, as a list is read, and scrolls.
 */
export function placeMenu(
  anchor: Rect,
  menu: { width: number; height: number },
  viewport: { width: number; height: number },
  margin = 8,
  minBelow = Infinity,
): MenuPlacement {
  // Right-aligned to its button, as before, then pulled back onto the screen.
  // The left edge wins when the menu is wider than the viewport.
  const rightmost = viewport.width - margin - menu.width;
  const left = Math.max(margin, Math.min(anchor.right - menu.width, rightmost));

  const below = viewport.height - margin - (anchor.bottom + GAP_PX);
  const above = anchor.top - GAP_PX - margin;

  // Below if it fits there, or there is at least `minBelow` to scroll in;
  // otherwise whichever side has more room.
  const enoughBelow = below >= Math.min(menu.height, minBelow);
  if (!enoughBelow && above > below) {
    const height = Math.min(menu.height, above);
    return { left, top: anchor.top - GAP_PX - height, maxHeight: above };
  }
  return { left, top: anchor.bottom + GAP_PX, maxHeight: Math.max(0, below) };
}
