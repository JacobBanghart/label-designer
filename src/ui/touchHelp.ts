/**
 * The touch gestures, for the help dialog on a touch screen.
 *
 * The keyboard list says nothing to someone holding a phone, and the gestures
 * (long-press to add to the selection, a drag on empty space to pan) have no
 * other on-screen trace. Kept in step with touchStartMode and LabelCanvas.
 */

export interface Gesture {
  gesture: string;
  action: string;
}

export const TOUCH_GESTURES: readonly Gesture[] = [
  { gesture: "Tap an element", action: "Select it" },
  { gesture: "Double-tap text", action: "Type on the label" },
  { gesture: "Drag an element", action: "Move it" },
  { gesture: "Drag a handle", action: "Resize or rotate" },
  { gesture: "Long-press, or turn on Multi-select", action: "Add to the selection" },
  { gesture: "Drag on empty space", action: "Pan the view" },
  { gesture: "Pinch", action: "Zoom" },
  { gesture: "Drag with a shape tool", action: "Draw the shape" },
];
