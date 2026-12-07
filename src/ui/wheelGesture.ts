/**
 * What the mouse wheel and trackpad do over the canvas.
 *
 * The desktop conventions every design tool shares:
 *
 *  - Ctrl/Cmd + wheel zooms about the pointer. A trackpad pinch arrives as a
 *    wheel event with ctrlKey set, so it zooms the same way for free.
 *  - A plain wheel, or a two-finger trackpad scroll, pans. Shift + wheel pans
 *    sideways on a mouse that has only a vertical wheel.
 *  - Scrolling over the one selected text element resizes its type -- an
 *    older shortcut here, kept because nothing else offers it so directly.
 *
 * The last two collide: a pan can carry the selected text under a stationary
 * pointer, which would turn the rest of that scroll into a font change. So a
 * scroll keeps the meaning it started with until the wheel has been still for
 * WHEEL_SESSION_MS. To pan across selected text, start scrolling off it (or
 * deselect it); to resize the type, start scrolling on it.
 */

export type WheelMode = "zoom" | "pan" | "resizeText";

export interface WheelSession {
  mode: WheelMode;
  /** Event timestamp, ms. */
  at: number;
}

/** A gap longer than this between wheel events starts a new scroll. */
export const WHEEL_SESSION_MS = 300;

export function wheelMode(input: {
  /** Ctrl or Cmd held, or a trackpad pinch. */
  zoomKey: boolean;
  /** The pointer is over the single selected text element. */
  overSelectedText: boolean;
  now: number;
  last: WheelSession | null;
}): WheelMode {
  if (input.zoomKey) return "zoom";
  const last = input.last;
  if (last && last.mode !== "zoom" && input.now - last.at < WHEEL_SESSION_MS) return last.mode;
  return input.overSelectedText ? "resizeText" : "pan";
}

/** DOM_DELTA_LINE: some mice report whole lines rather than pixels. */
const LINE_PX = 16;

function toPixels(delta: number, deltaMode: number): number {
  return deltaMode === 1 ? delta * LINE_PX : deltaMode === 2 ? delta * LINE_PX * 20 : delta;
}

/**
 * The pan, in screen pixels, for one wheel event. Content follows the fingers
 * on a trackpad, so the view moves opposite to the delta.
 */
export function wheelPan(event: {
  deltaX: number;
  deltaY: number;
  deltaMode: number;
  shiftKey: boolean;
}): { dx: number; dy: number } {
  const x = toPixels(event.deltaX, event.deltaMode);
  const y = toPixels(event.deltaY, event.deltaMode);
  // Shift + a vertical-only wheel means "sideways". Browsers that already
  // swapped the axes report deltaX, and are left alone.
  if (event.shiftKey && x === 0) return { dx: -y, dy: 0 };
  return { dx: -x, dy: -y };
}

/**
 * Cap on one event's zoom delta, in pixels. A mouse wheel notch is 100-120,
 * which uncapped would jump the zoom by 70%; a pinch sends a few pixels at a
 * time and is never near the cap.
 */
const MAX_ZOOM_DELTA = 25;
const ZOOM_PER_PX = 0.01;

/** The zoom after one Ctrl+wheel or pinch event, before clamping. */
export function wheelZoom(scale: number, event: { deltaY: number; deltaMode: number }): number {
  const delta = Math.max(
    -MAX_ZOOM_DELTA,
    Math.min(MAX_ZOOM_DELTA, toPixels(event.deltaY, event.deltaMode)),
  );
  return scale * Math.exp(-delta * ZOOM_PER_PX);
}
