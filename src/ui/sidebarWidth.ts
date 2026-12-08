/**
 * The desktop sidebar's width, which the user can drag or key to resize.
 *
 * A per-browser view preference like the display unit: not part of any label.
 * The stored width is what the user chose; the width shown is that, clamped so
 * the canvas keeps room in a narrower window. Shrinking a window therefore
 * never forgets the choice, and widening it back restores it.
 */

export const SIDEBAR_WIDTH_KEY = "label-designer:sidebar-width";
export const DEFAULT_SIDEBAR_WIDTH = 280;
export const MIN_SIDEBAR_WIDTH = 240;
export const MAX_SIDEBAR_WIDTH = 640;
/** The canvas never gets squeezed below this by a wide sidebar. */
export const MIN_STAGE_WIDTH = 420;
/** Arrow keys move the divider by this much; with Shift, by `BIG_STEP`. */
export const STEP = 16;
export const BIG_STEP = 64;

/** The widest the sidebar may be in a window this wide. */
export function maxSidebarWidth(viewportWidth: number): number {
  return Math.max(MIN_SIDEBAR_WIDTH, Math.min(MAX_SIDEBAR_WIDTH, viewportWidth - MIN_STAGE_WIDTH));
}

/** A width the sidebar can actually take in a window this wide, in whole px. */
export function clampSidebarWidth(width: number, viewportWidth: number): number {
  if (!Number.isFinite(width)) return DEFAULT_SIDEBAR_WIDTH;
  return Math.round(Math.min(maxSidebarWidth(viewportWidth), Math.max(MIN_SIDEBAR_WIDTH, width)));
}

/** The stored width, or the default when unset, unreadable or not a number. */
export function readSidebarWidth(
  storage: Pick<Storage, "getItem"> | null = globalThis.localStorage ?? null,
): number {
  try {
    const raw = storage?.getItem(SIDEBAR_WIDTH_KEY) ?? null;
    const value = raw === null ? Number.NaN : Number(raw);
    return Number.isFinite(value) && value > 0 ? value : DEFAULT_SIDEBAR_WIDTH;
  } catch {
    return DEFAULT_SIDEBAR_WIDTH;
  }
}

/**
 * The width a key press on the divider asks for, or null for keys it ignores.
 * The sidebar is on the right, so moving the divider left widens it.
 */
export function keyedSidebarWidth(
  key: string,
  shift: boolean,
  current: number,
  viewportWidth: number,
): number | null {
  const step = shift ? BIG_STEP : STEP;
  switch (key) {
    case "ArrowLeft":
      return clampSidebarWidth(current + step, viewportWidth);
    case "ArrowRight":
      return clampSidebarWidth(current - step, viewportWidth);
    case "Home":
      return MIN_SIDEBAR_WIDTH;
    case "End":
      return maxSidebarWidth(viewportWidth);
    case "Enter":
      return clampSidebarWidth(DEFAULT_SIDEBAR_WIDTH, viewportWidth);
    default:
      return null;
  }
}
