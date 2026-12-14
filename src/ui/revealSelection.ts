/**
 * Keeping the selection in view when the canvas gets smaller.
 *
 * On a phone, selecting an element raises the bottom sheet, and editing text
 * brings up the on-screen keyboard. Both shrink the stage (the sheet takes its
 * share of the body, the keyboard shrinks the app; see useKeyboardViewport),
 * and the label stays centred in what is left. Fitted, the whole label re-fits
 * and nothing is lost; zoomed in, an element below the middle slid under the
 * sheet or the keyboard, just as it was tapped.
 *
 * The rule: when the stage shrinks and the selection was in view before, pan
 * just enough to keep it in view, along the axis that shrank. Panning is the
 * user's and is never undone:
 * only a shrink moves the view, and only for a selection the user could see,
 * so one they panned out of sight stays there.
 *
 * Pure geometry in screen pixels, so it is tested without a browser.
 */

export interface ScreenBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface Size {
  width: number;
  height: number;
}

/** Room to keep between the selection and each edge of the stage, in screen px. */
export interface Margins {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** The view, as App holds it: scale, and pan in screen pixels from centred. */
export interface View {
  stage: Size;
  scale: number;
  pan: { x: number; y: number };
}

/**
 * Where a box in label device pixels lands on the stage. The label is centred
 * in the stage and then panned (the same offsets App gives the canvas).
 */
export function toScreen(
  box: { left: number; top: number; right: number; bottom: number },
  label: Size,
  view: View,
): ScreenBox {
  const originX = (view.stage.width - label.width * view.scale) / 2 + view.pan.x;
  const originY = (view.stage.height - label.height * view.scale) / 2 + view.pan.y;
  return {
    left: originX + box.left * view.scale,
    top: originY + box.top * view.scale,
    right: originX + box.right * view.scale,
    bottom: originY + box.bottom * view.scale,
  };
}

/** Whether any of the box is on the stage. */
export function inView(box: ScreenBox, stage: Size): boolean {
  return box.right > 0 && box.left < stage.width && box.bottom > 0 && box.top < stage.height;
}

/** The pan along one axis that brings [start, end] inside [low, high]. */
function axisShift(start: number, end: number, low: number, high: number): number {
  // Too big to fit: its start (the top of the text, the left of a line)
  // matters most, unless it already fills the room.
  if (end - start > high - low) return start <= low && end >= high ? 0 : low - start;
  if (start < low) return low - start;
  if (end > high) return high - end;
  return 0;
}

/** How far to pan (screen px) so the box sits inside the stage less its margins. */
export function revealShift(
  box: ScreenBox,
  stage: Size,
  margins: Margins,
): { x: number; y: number } {
  return {
    x: axisShift(box.left, box.right, margins.left, stage.width - margins.right),
    y: axisShift(box.top, box.bottom, margins.top, stage.height - margins.bottom),
  };
}

/**
 * The pan shift to apply after the stage changed size from `before` to
 * `after`, or null to leave the view alone: the stage did not shrink, there is
 * no selection, or the selection was not in view before the change.
 */
export function panAfterResize(
  selection: { left: number; top: number; right: number; bottom: number } | null,
  label: Size,
  before: View,
  after: View,
  margins: Margins,
): { x: number; y: number } | null {
  if (!selection) return null;
  const narrower = after.stage.width < before.stage.width - 0.5;
  const shorter = after.stage.height < before.stage.height - 0.5;
  if (!narrower && !shorter) return null;
  if (before.stage.width <= 0 || before.stage.height <= 0) return null;
  if (!inView(toScreen(selection, label, before), before.stage)) return null;
  const reveal = revealShift(toScreen(selection, label, after), after.stage, margins);
  // Only along the axis that shrank: the sheet and the keyboard take height,
  // and the user's own sideways framing is left as they made it.
  const shift = { x: narrower ? reveal.x : 0, y: shorter ? reveal.y : 0 };
  return shift.x === 0 && shift.y === 0 ? null : shift;
}
