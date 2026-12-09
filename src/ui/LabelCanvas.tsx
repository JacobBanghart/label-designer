/**
 * The editing surface.
 *
 * The Konva stage works in DEVICE PIXELS at the label's DPI (a 4x6 at 203 DPI
 * is 812x1218), and is scaled down only for display. Keeping the model at
 * device resolution means what the editor stores is exactly what the rasterizer
 * renders -- no unit conversion, no rounding drift.
 */

import { useEffect, useRef, useState } from "react";
import { Ellipse, Group, Layer, Line, Rect, Stage, Transformer } from "react-konva";
import type Konva from "konva";
import type { KonvaEventObject } from "konva/lib/Node";

import {
  isBarcodeElement,
  isImageElement,
  isShapeElement,
  isTextElement,
  type Element,
  type LabelDocument,
} from "../core/document.ts";
import { documentGeometry, hasUnprintableArea } from "../core/label.ts";
import { fitBarcodeBox } from "../editor/barcodeFit.ts";
import type { EditorAction } from "../editor/store.ts";
import { boxElementFromDrag, polylineFromPoints, type ShapeKind } from "../editor/operations.ts";
import { shapeAt } from "../editor/placement.ts";
import { latticeHatch, unprintableBands } from "./hatch.ts";
import { ShapeNode } from "./ShapeNode.tsx";
import { ImageNode } from "./ImageNode.tsx";
import { TextNode } from "./TextNode.tsx";
import { ElementWarnings } from "./ElementWarnings.tsx";
import { BarcodeNode } from "./BarcodeNode.tsx";
import { MonoOverlay } from "./MonoOverlay.tsx";
import { boundingBox, computeSnap, type Guide } from "../editor/snapping.ts";
import { elementAt, topmostAt } from "../editor/hitTest.ts";
import { useCoarsePointer } from "./useCoarsePointer.ts";
import { lockEdgeResize, useAspectLock } from "./aspectLock.ts";
import { wheelMode, wheelPan, wheelZoom, type WheelSession } from "./wheelGesture.ts";
import { useSpaceHeld } from "./useSpaceHeld.ts";
import {
  LONG_PRESS_MS,
  TAP_SLOP_PX,
  distance,
  clampZoom,
  midpoint,
  movedBeyondSlop,
  panToPin,
  pinchZoom,
  screenToLabel,
  selectionOnPress,
  touchAnchors,
  touchHandleSize,
  touchHitRect,
  TOUCH_HANDLE_PADDING_PX,
  TOUCH_ROTATE_OFFSET_PX,
  touchStartMode,
  type Point,
  type TouchMode,
} from "./touchGestures.ts";

/** Magnetic pull radius, in SCREEN pixels; divided by scale at use. */
const SNAP_SCREEN_PX = 7;

/** Transformer handle size and rotate-handle distance, in screen pixels. */
const HANDLE_SIZE_PX = 12;
const ROTATE_HANDLE_OFFSET_PX = 28;

/**
 * Selection blue, for the Transformer and the per-element outlines. Darker than
 * Konva's default (#00a1ff, 2.6:1 on white) so a 1px box clears the 3:1 that
 * non-text graphics need against the white label.
 */
const SELECTION_COLOR = "#1a73e8";

/**
 * On touch every handle, the rotate knob included, keeps a fingertip-sized
 * target however small it is drawn (see touchHitRect).
 */
function touchAnchorHit(anchor: Konva.Rect) {
  anchor.hitFunc((context, shape) => {
    const hit = touchHitRect(shape.width());
    context.beginPath();
    context.rect(hit.x, hit.y, hit.width, hit.height);
    context.closePath();
    context.fillStrokeShape(shape);
  });
}

/**
 * Angles the rotate handle snaps to.
 *
 * Multiples of 15 cover everything a label is realistically set to -- upright,
 * the two sideways orientations, upside down, and the diagonals a banner gets
 * -- while staying fine enough not to feel like it is fighting the pointer.
 */
const ROTATION_SNAPS = Array.from({ length: 24 }, (_, i) => i * 15);

/**
 * How close to a snap angle the handle has to be before it takes hold.
 *
 * Deliberately well under half the 15 degree step: at half, every angle is
 * inside some snap's pull and free rotation becomes unreachable.
 */
const ROTATION_SNAP_TOLERANCE = 5;

/** A right press that moves no further than this is a click (menu), not a pan. */
const RIGHT_CLICK_SLOP_PX = 4;

/** Screen pixels between the hatch lines over bands the printer can't print. */
const BAND_HATCH_SPACING = 7;
/**
 * Plain grey, no colour of its own. The hatch is what says "the printer can't
 * reach this", so it clears the 3:1 non-text contrast on the white label
 * (3.7:1) and on die-cut stock's grey (3.2:1); #a6a6a6 was 2.4:1.
 */
const BAND_HATCH_STROKE = "#858585";

/** null means the select/move tool. */
export type Tool = ShapeKind | null;

interface Props {
  doc: LabelDocument;
  selectedIds: readonly string[];
  /** Elements that would be clipped on print. */
  clippedIds: readonly string[];
  /** Element currently being edited inline, if any. */
  editingId: string | null;
  onEditStart: (id: string) => void;
  scale: number;
  /** Stage size in SCREEN pixels. The stage fills the panel, not just the label. */
  stageWidth: number;
  stageHeight: number;
  /** Where the label sits within the stage, in LABEL pixels. */
  offsetX: number;
  offsetY: number;
  /** Right- or middle-drag pans the view by this many screen pixels. */
  onPanBy: (dx: number, dy: number) => void;
  tool: Tool;
  onToolUsed: () => void;
  /**
   * A right-click that did not drag, at a screen point, on the topmost element
   * there (null: empty space). Opens the context menu; a right-drag pans.
   */
  onContextMenuAt?: (clientX: number, clientY: number, hitId: string | null) => void;
  dispatch: (action: EditorAction) => void;
  /** The printer's 1-bit raster, laid over the artwork in "1-bit view". */
  monoImage?: HTMLCanvasElement | null;
  /** Taps and long-presses add to the selection instead of replacing it. */
  multiSelect?: boolean;
  /** A pinch sets zoom and pan together (pan in screen pixels, as App holds it). */
  onViewChange?: (zoom: number, pan: Point) => void;
}

/** One touch gesture in progress, from first finger down to last finger up. */
interface TouchGesture {
  mode: TouchMode;
  /** First finger, screen px relative to the stage. */
  start: Point;
  last: Point;
  /** Past the tap slop: a drag, not a tap. */
  moved: boolean;
  pinch?: { startZoom: number; startDistance: number; anchor: Point };
}

/** Touch points in screen px relative to the stage container. */
function touchPoints(stage: Konva.Stage, evt: TouchEvent): Point[] {
  const rect = stage.container().getBoundingClientRect();
  return Array.from(evt.touches, (touch) => ({
    x: touch.clientX - rect.left,
    y: touch.clientY - rect.top,
  }));
}

export function LabelCanvas({
  doc,
  selectedIds,
  clippedIds,
  editingId,
  onEditStart,
  scale,
  stageWidth,
  stageHeight,
  offsetX,
  offsetY,
  onPanBy,
  tool,
  onToolUsed,
  onContextMenuAt,
  dispatch,
  monoImage,
  multiSelect = false,
  onViewChange,
}: Props) {
  const coarse = useCoarsePointer();
  const geometry = documentGeometry(doc);
  /**
   * Not all of the bounding box prints: round, rounded corners, or a receipt
   * or Brother DK roll whose printhead stops short of the paper's edges.
   */
  const diecut = hasUnprintableArea(geometry);
  /** The printable band: the paper less the side bands (receipts, Brother DK). */
  const band = {
    x: geometry.unprintableXPx,
    y: geometry.unprintableYPx,
    width: geometry.widthPx - 2 * geometry.unprintableXPx,
    height: geometry.heightPx - 2 * geometry.unprintableYPx,
  };
  const sideBands = band.x > 0 || band.y > 0;
  const transformerRef = useRef<Konva.Transformer>(null);
  const layerRef = useRef<Konva.Layer>(null);
  const stageRef = useRef<Konva.Stage>(null);

  // Points of the stroke currently being drawn, in label coordinates. Held in
  // component state rather than the document so an in-progress gesture never
  // enters undo history.
  const [draft, setDraft] = useState<number[] | null>(null);

  // Shift bypasses rotation snapping, for the rare angle that is not a multiple
  // of 15. Read from the window rather than the transform event because Konva
  // does not re-evaluate the snap props mid-gesture from the event itself.
  // The same key unlocks an image's aspect ratio for the drag (see aspectLock),
  // read through a ref by the edge-handle bound, which runs mid-gesture.
  const [freeRotate, setFreeRotate] = useState(false);
  const shiftHeld = useRef(false);
  useEffect(() => {
    const sync = (event: KeyboardEvent) => {
      shiftHeld.current = event.shiftKey;
      setFreeRotate(event.shiftKey);
    };
    window.addEventListener("keydown", sync);
    window.addEventListener("keyup", sync);
    // A window that loses focus mid-drag never delivers the keyup.
    const clear = () => {
      shiftHeld.current = false;
      setFreeRotate(false);
    };
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("keydown", sync);
      window.removeEventListener("keyup", sync);
      window.removeEventListener("blur", clear);
    };
  }, []);

  // Alignment guides for the drag in progress. Also view-only state.
  const [guides, setGuides] = useState<readonly Guide[]>([]);

  // Rubber-band rectangle, in label coordinates, while selecting.
  const [marquee, setMarquee] = useState<[number, number, number, number] | null>(null);

  /*
   * Panning with the right (or middle) button.
   *
   * Kept in a ref rather than state: it updates on every mousemove and none of
   * it needs to trigger a render -- the pan itself lives in the parent.
   */
  const panning = useRef<{ x: number; y: number } | null>(null);
  /** Where a right-button press began, to tell a right-click from a right-drag pan. */
  const rightPress = useRef<{ x: number; y: number } | null>(null);
  const [panActive, setPanActive] = useState(false);

  // Space + left-drag pans too (see useSpaceHeld for when Space is claimed).
  const spaceHeld = useSpaceHeld(
    () => stageRef.current?.container() ?? null,
    () => stageRef.current?.container().closest(".stage-area") ?? null,
  );

  /** The scroll in progress, so it keeps one meaning throughout (wheelGesture.ts). */
  const wheelSession = useRef<WheelSession | null>(null);

  /** The single selected text element, if the pointer is over it. */
  function selectedTextUnderPointer() {
    if (selectedIds.length !== 1) return null;
    const element = doc.elements.find((el) => el.id === selectedIds[0]);
    if (!element || !isTextElement(element)) return null;
    const point = pointerInLabelSpace();
    if (!point) return null;
    const box = boundingBox(element);
    const inside =
      point[0] >= box.left &&
      point[0] <= box.right &&
      point[1] >= box.top &&
      point[1] <= box.bottom;
    return inside ? element : null;
  }

  function handleWheel(evt: WheelEvent) {
    const stage = stageRef.current;
    if (!stage) return;
    stage.setPointersPositions(evt);
    const textUnder = selectedTextUnderPointer();
    const mode = wheelMode({
      zoomKey: evt.ctrlKey || evt.metaKey,
      overSelectedText: textUnder !== null,
      now: evt.timeStamp,
      last: wheelSession.current,
    });
    wheelSession.current = { mode, at: evt.timeStamp };
    // Never the page's own scroll or the browser's Ctrl+wheel page zoom.
    evt.preventDefault();

    if (mode === "zoom") {
      const pointer = stage.getPointerPosition();
      if (!pointer || !onViewChange) return;
      const zoom = clampZoom(wheelZoom(scale, evt));
      // The label point under the pointer stays under it.
      const anchor = screenToLabel(pointer, scale, { x: offsetX, y: offsetY });
      onViewChange(
        zoom,
        panToPin(
          anchor,
          pointer,
          zoom,
          { width: stageWidth, height: stageHeight },
          { width: geometry.widthPx, height: geometry.heightPx },
        ),
      );
      return;
    }

    if (mode === "resizeText") {
      // The scroll began on the selected text; it keeps resizing that text
      // even if the type grows out from under the pointer.
      const element = doc.elements.find((el) => el.id === selectedIds[0]);
      if (!element || !isTextElement(element) || selectedIds.length !== 1) return;
      // Proportional so big type changes fast and small type stays adjustable.
      const step = Math.max(1, Math.round(element.fontSizePx * 0.06));
      const delta = evt.deltaY < 0 ? step : -step;
      dispatch({
        type: "update",
        id: element.id,
        patch: { fontSizePx: Math.max(4, element.fontSizePx + delta) },
      });
      return;
    }

    const { dx, dy } = wheelPan(evt);
    onPanBy(dx, dy);
  }

  /*
   * Snap an element being dragged, and record the guides to draw.
   *
   * The threshold is divided by the display scale so the magnetic pull is a
   * constant number of SCREEN pixels. In label space it would be ~8px on a
   * zoomed-out 4x6 and feel far stronger than on a 2x1.
   */
  function onDragPosition(moving: Element) {
    if (snapDisabled.current) {
      setGuides([]);
      return { dx: 0, dy: 0 };
    }
    const result = computeSnap(moving, doc.elements, geometry, SNAP_SCREEN_PX / scale);
    setGuides(result.guides);
    return result;
  }

  function onDragDone() {
    setGuides([]);
  }

  /**
   * Finish a rubber-band selection.
   *
   * Selects anything the band INTERSECTS rather than fully contains -- on a
   * label the elements are large relative to the canvas, and requiring full
   * containment makes the gesture feel broken.
   */
  function commitMarquee(additive: boolean) {
    if (!marquee) return;
    const [x1, y1, x2, y2] = marquee;
    setMarquee(null);

    const left = Math.min(x1, x2);
    const right = Math.max(x1, x2);
    const top = Math.min(y1, y2);
    const bottom = Math.max(y1, y2);

    // A click rather than a drag: leave the selection as the mousedown set it.
    if (right - left < 3 && bottom - top < 3) return;

    const hit = doc.elements
      .filter((element) => {
        const box = boundingBox(element);
        return box.left < right && box.right > left && box.top < bottom && box.bottom > top;
      })
      .map((element) => element.id);

    const ids = additive ? [...new Set([...selectedIds, ...hit])] : hit;
    dispatch({ type: "selectMany", ids });
  }

  // Holding Alt suspends snapping, the usual convention for nudging something
  // into a position the guides keep pulling it out of.
  const snapDisabled = useRef(false);
  useEffect(() => {
    const set = (event: KeyboardEvent) => {
      snapDisabled.current = event.altKey;
    };
    window.addEventListener("keydown", set);
    window.addEventListener("keyup", set);
    return () => {
      window.removeEventListener("keydown", set);
      window.removeEventListener("keyup", set);
    };
  }, []);

  /** Pointer position in label device pixels, undoing the display scale. */
  function pointerInLabelSpace(): [number, number] | null {
    const stage = stageRef.current;
    const position = stage?.getPointerPosition();
    if (!position) return null;
    // Stage coordinates include the offset that centres the label; label space
    // does not. Everything outside this function works in label coordinates.
    return [position.x / scale - offsetX, position.y / scale - offsetY];
  }

  function handleDrawStart() {
    if (!tool) return;
    const point = pointerInLabelSpace();
    if (!point) return;
    setDraft([point[0], point[1]]);
  }

  function handleDrawMove() {
    if (!tool || !draft) return;
    const point = pointerInLabelSpace();
    if (!point) return;

    setDraft((current) => {
      if (!current) return current;
      // Freehand accumulates every sample; the others are two-point gestures
      // where the second point simply tracks the cursor.
      if (tool === "freehand") return [...current, point[0], point[1]];
      return [current[0]!, current[1]!, point[0], point[1]];
    });
  }

  function handleDrawEnd() {
    if (!tool || !draft) return;
    const points = draft;
    setDraft(null);

    const drawn =
      tool === "rect" || tool === "ellipse"
        ? boxElementFromDrag(doc, tool, points)
        : polylineFromPoints(doc, tool, points);

    // A click without a drag places a default-size shape at the click, so
    // nothing needs a drag (WCAG 2.5.7). The pen has no default stroke: a
    // click with it places nothing and keeps the pen.
    const element = drawn ?? shapeAt(doc, tool, { x: points[0]!, y: points[1]! });
    if (!element) return;
    dispatch({ type: "addElement", element });
    onToolUsed();
  }

  /*
   * Double-click to edit text, from the browser's own dblclick rather than
   * Konva's. Konva only reports a double-click when both clicks hit the same
   * shape, and the first click on unselected text brings up the transformer,
   * whose handles can then take the second click. The document decides instead.
   */
  const onDoubleClick = useRef<(event: MouseEvent) => void>(() => {});
  onDoubleClick.current = (event) => {
    const stage = stageRef.current;
    if (tool || !stage) return;
    stage.setPointersPositions(event);
    const point = pointerInLabelSpace();
    const hit = point && elementAt(doc.elements, point[0], point[1]);
    if (hit && isTextElement(hit)) {
      dispatch({ type: "select", id: hit.id });
      onEditStart(hit.id);
    }
  };
  useEffect(() => {
    const container = stageRef.current?.container();
    if (!container) return;
    const listener = (event: MouseEvent) => onDoubleClick.current(event);
    container.addEventListener("dblclick", listener);
    return () => container.removeEventListener("dblclick", listener);
  }, []);

  /*
   * Touch.
   *
   * A finger has no right button, no shift key and no hover, so it gets its
   * own vocabulary: tap selects, drag moves, a drag on empty space pans, two
   * fingers pinch-zoom and pan, and a long-press adds to the selection. Mouse
   * input never reaches these handlers -- Konva reports it as mouse events --
   * so the desktop gestures above are untouched.
   */
  const touch = useRef<TouchGesture | null>(null);
  const longPress = useRef<number | null>(null);
  // Set when a gesture has already acted on the finger that is lifting, so the
  // tap Konva fires on touchend does not act on it a second time.
  const suppressTap = useRef(false);

  function cancelLongPress() {
    if (longPress.current !== null) window.clearTimeout(longPress.current);
    longPress.current = null;
  }

  useEffect(() => cancelLongPress, []);

  /** Abandon any element drag Konva has started or is about to start. */
  function cancelElementDrags() {
    const layer = layerRef.current;
    if (!layer) return;
    for (const node of layer.find((n: Konva.Node) => n.draggable())) {
      // Toggling draggable is Konva's own way to drop both a running drag and
      // one still waiting for the pointer to pass the drag distance.
      node.draggable(false);
      node.draggable(true);
    }
  }

  /** The element a Konva event target belongs to, if any. */
  function elementIdOf(node: Konva.Node | null): string | null {
    for (let current = node; current; current = current.getParent()) {
      const id = current.id();
      if (id && doc.elements.some((element) => element.id === id)) return id;
    }
    return null;
  }

  function handleTouchStart(event: KonvaEventObject<TouchEvent>) {
    const stage = stageRef.current;
    if (!stage) return;
    // No page scroll or zoom, and no emulated mouse events after a tap -- those
    // would replay this gesture through the mouse handlers.
    if (event.evt.cancelable) event.evt.preventDefault();
    const points = touchPoints(stage, event.evt);
    const first = points[0];
    if (!first) return;

    if (points.length >= 2) {
      // A second finger turns whatever the first was doing into a pinch.
      cancelLongPress();
      cancelElementDrags();
      // A first finger on a handle has started a resize, and while Konva is
      // transforming it sends the stage no move events at all.
      transformerRef.current?.stopTransform();
      setDraft(null);
      setMarquee(null);
      suppressTap.current = true;
      const second = points[1]!;
      const centre = midpoint(first, second);
      touch.current = {
        mode: "pinch",
        start: centre,
        last: centre,
        moved: true,
        pinch: {
          startZoom: scale,
          startDistance: distance(first, second),
          anchor: screenToLabel(centre, scale, { x: offsetX, y: offsetY }),
        },
      };
      return;
    }

    suppressTap.current = false;
    // A fingertip wobbles; give it the tap slop before an element starts moving.
    stage.dragDistance(TAP_SLOP_PX);
    const targetId = elementIdOf(event.target);
    const mode = touchStartMode({
      touches: 1,
      onElement: event.target !== stage,
      tool,
      multiSelect,
    });
    touch.current = { mode, start: first, last: first, moved: false };

    if (mode === "draw") {
      handleDrawStart();
    } else if (mode === "marquee") {
      const point = pointerInLabelSpace();
      if (point) setMarquee([point[0], point[1], point[0], point[1]]);
    } else if (mode === "element" && targetId) {
      longPress.current = window.setTimeout(() => {
        longPress.current = null;
        if (!touch.current || touch.current.moved) return;
        cancelElementDrags();
        suppressTap.current = true;
        dispatch({ type: "toggleSelect", id: targetId });
        navigator.vibrate?.(10);
      }, LONG_PRESS_MS);
    }
  }

  function handleTouchMove(event: KonvaEventObject<TouchEvent>) {
    const stage = stageRef.current;
    const gesture = touch.current;
    if (!stage || !gesture) return;
    if (event.evt.cancelable) event.evt.preventDefault();
    const points = touchPoints(stage, event.evt);

    if (gesture.mode === "pinch") {
      const [first, second] = points;
      if (!first || !second || !gesture.pinch) return;
      const zoom = pinchZoom(
        gesture.pinch.startZoom,
        gesture.pinch.startDistance,
        distance(first, second),
      );
      onViewChange?.(
        zoom,
        panToPin(
          gesture.pinch.anchor,
          midpoint(first, second),
          zoom,
          { width: stageWidth, height: stageHeight },
          { width: geometry.widthPx, height: geometry.heightPx },
        ),
      );
      return;
    }

    const point = points[0];
    if (!point) return;
    if (!gesture.moved) {
      if (!movedBeyondSlop(gesture.start, point)) return;
      gesture.moved = true;
      cancelLongPress();
      // A finger that travelled was not a tap, whatever it ends on.
      suppressTap.current = true;
    }

    if (gesture.mode === "draw") {
      handleDrawMove();
    } else if (gesture.mode === "pan") {
      onPanBy(point.x - gesture.last.x, point.y - gesture.last.y);
    } else if (gesture.mode === "marquee") {
      const label = pointerInLabelSpace();
      if (label) setMarquee((current) => current && [current[0], current[1], label[0], label[1]]);
    }
    gesture.last = point;
  }

  function handleTouchEnd(event: KonvaEventObject<TouchEvent>) {
    const gesture = touch.current;
    if (!gesture) return;
    if (event.evt.cancelable) event.evt.preventDefault();
    cancelLongPress();

    if (gesture.mode === "pinch") {
      // Lifting one of two fingers ends the pinch but must not turn the other
      // into a pan; the gesture is over once every finger is up.
      if (event.evt.touches.length === 0) touch.current = null;
      return;
    }
    touch.current = null;

    if (gesture.mode === "draw") handleDrawEnd();
    else if (gesture.mode === "marquee") commitMarquee(true);
    // A tap on empty space clears the selection, as a click does.
    else if (gesture.mode === "pan" && !gesture.moved) dispatch({ type: "select", id: null });
  }

  function handleTouchCancel() {
    cancelLongPress();
    touch.current = null;
    setDraft(null);
    setMarquee(null);
  }

  /*
   * On touch, which handles fit the selection (see touchAnchors). Measured from
   * the selection's bounding box in screen pixels; undefined on a mouse, which
   * leaves Konva's default of all eight.
   */
  // Drawn small, scaled with the label on screen; hit areas stay fingertip-sized.
  const touchHandle = touchHandleSize(Math.min(geometry.widthPx, geometry.heightPx) * scale);
  let enabledAnchors: string[] | undefined;
  if (coarse) {
    const boxes = doc.elements
      .filter((element) => selectedIds.includes(element.id))
      .map((element) => boundingBox(element));
    if (boxes.length > 0) {
      const width = Math.max(...boxes.map((b) => b.right)) - Math.min(...boxes.map((b) => b.left));
      const height = Math.max(...boxes.map((b) => b.bottom)) - Math.min(...boxes.map((b) => b.top));
      enabledAnchors = touchAnchors(width * scale, height * scale);
    }
  }

  /*
   * Images keep their proportions by default (see aspectLock.ts): keepRatio
   * locks the corners, with Shift inverted to unlock them; the edge handles are
   * locked in boundBoxFunc. Shapes and text keep stretching freely, Shift-drag
   * on a corner to keep their proportions, as before.
   */
  const [aspectLocked] = useAspectLock();
  const imageLocked =
    aspectLocked &&
    doc.elements.some((element) => selectedIds.includes(element.id) && isImageElement(element));

  // Attach the transformer to whichever node is selected.
  useEffect(() => {
    const transformer = transformerRef.current;
    const layer = layerRef.current;
    if (!transformer || !layer) return;

    const nodes = selectedIds
      .map((id) => layer.findOne(`#${id}`))
      .filter((node): node is Konva.Node => Boolean(node));
    transformer.nodes(nodes);
    transformer.getLayer()?.batchDraw();
  }, [selectedIds, doc]);

  return (
    <Stage
      ref={stageRef}
      width={stageWidth}
      height={stageHeight}
      scaleX={scale}
      scaleY={scale}
      onContextMenu={(event) => {
        // The right button pans, so its menu would fire on every pan release.
        event.evt.preventDefault();
      }}
      onMouseDown={(event) => {
        // Touch raises the drag threshold to absorb finger wobble; a mouse is
        // precise, and moves the moment it drags.
        stageRef.current?.dragDistance(0);
        // Right or middle button, or any button with Space held, starts a pan and
        // does nothing else: it must not draw, select, or clear the selection.
        if (event.evt.button === 2 || event.evt.button === 1 || spaceHeld) {
          event.evt.preventDefault();
          rightPress.current =
            event.evt.button === 2 ? { x: event.evt.clientX, y: event.evt.clientY } : null;
          panning.current = { x: event.evt.clientX, y: event.evt.clientY };
          setPanActive(true);
          return;
        }
        if (tool) {
          handleDrawStart();
          return;
        }
        if (event.target !== event.target.getStage()) return;

        // Empty space: begin a rubber-band selection. Shift keeps the current
        // selection so a marquee can extend it.
        if (!event.evt.shiftKey) dispatch({ type: "select", id: null });
        const point = pointerInLabelSpace();
        if (point) setMarquee([point[0], point[1], point[0], point[1]]);
      }}
      onMouseMove={(event) => {
        if (panning.current) {
          onPanBy(event.evt.clientX - panning.current.x, event.evt.clientY - panning.current.y);
          panning.current = { x: event.evt.clientX, y: event.evt.clientY };
          return;
        }
        handleDrawMove();
        if (!marquee) return;
        const point = pointerInLabelSpace();
        if (point) setMarquee([marquee[0], marquee[1], point[0], point[1]]);
        void event;
      }}
      onMouseUp={(event) => {
        if (panning.current) {
          panning.current = null;
          setPanActive(false);
          const press = rightPress.current;
          rightPress.current = null;
          if (press && event.evt.button === 2 && onContextMenuAt) {
            const { clientX, clientY } = event.evt;
            if (Math.hypot(clientX - press.x, clientY - press.y) <= RIGHT_CLICK_SLOP_PX) {
              const point = pointerInLabelSpace();
              const hit = point && topmostAt(doc.elements, point[0], point[1]);
              onContextMenuAt(clientX, clientY, hit ? hit.id : null);
            }
          }
          return;
        }
        handleDrawEnd();
        commitMarquee(event.evt.shiftKey);
      }}
      onMouseLeave={() => {
        panning.current = null;
        rightPress.current = null;
        setPanActive(false);
        handleDrawEnd();
        setMarquee(null);
      }}
      onWheel={(event) => handleWheel(event.evt)}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchCancel}
      style={{
        // The workspace, not the label. The label itself is drawn inside.
        background: "transparent",
        cursor: panActive ? "grabbing" : spaceHeld ? "grab" : tool ? "crosshair" : "default",
        // Every touch gesture here is the canvas's own; the browser must not
        // also scroll or zoom the page. Only the stage, so the rest of the page
        // still scrolls normally.
        touchAction: "none",
      }}
    >
      <Layer ref={layerRef}>
        {/* Shifted so label coordinates stay label coordinates everywhere else:
            only this one Group knows about the workspace padding. */}
        <Group x={offsetX} y={offsetY}>
          {/* The label surface. Anything outside it will not print. */}
          <Rect
            x={0}
            y={0}
            width={geometry.widthPx}
            height={geometry.heightPx}
            fill={diecut ? "#eceef2" : "#ffffff"}
            shadowColor="#000000"
            shadowOpacity={0.25}
            shadowBlur={6 / scale}
            shadowOffsetY={1 / scale}
            listening={false}
          />
          {geometry.shape === "rect" && geometry.cornerRadiusPx > 0 && (
            <Rect
              x={0}
              y={0}
              width={geometry.widthPx}
              height={geometry.heightPx}
              cornerRadius={geometry.cornerRadiusPx}
              fill="#ffffff"
              listening={false}
            />
          )}
          {sideBands && <Rect {...band} fill="#ffffff" listening={false} />}
          {/* The bands the printer never reaches, hatched so they read as
              "not here" at a glance; grey only, like the rest of the stage. */}
          {sideBands &&
            unprintableBands(geometry.widthPx, geometry.heightPx, band.x, band.y).flatMap(
              (box, b) =>
                latticeHatch(box, BAND_HATCH_SPACING / scale).map((points, i) => (
                  <Line
                    key={`band-${b}-${i}`}
                    points={points}
                    stroke={BAND_HATCH_STROKE}
                    strokeWidth={1 / scale}
                    listening={false}
                  />
                )),
            )}
          {geometry.shape === "round" && (
            <Ellipse
              x={geometry.widthPx / 2}
              y={geometry.heightPx / 2}
              radiusX={geometry.widthPx / 2}
              radiusY={geometry.heightPx / 2}
              fill="#ffffff"
              listening={false}
            />
          )}

          {/*
          Clip to the die-cut, mirroring what the rasterizer does. Without this
          the editor would happily show artwork in the corners of a round label
          that silently vanishes on print.
        */}
          <Group
            clipFunc={
              geometry.shape === "round"
                ? (ctx) => {
                    ctx.beginPath();
                    ctx.ellipse(
                      geometry.widthPx / 2,
                      geometry.heightPx / 2,
                      geometry.widthPx / 2,
                      geometry.heightPx / 2,
                      0,
                      0,
                      Math.PI * 2,
                    );
                    ctx.closePath();
                  }
                : sideBands
                  ? (ctx) => {
                      ctx.beginPath();
                      ctx.rect(band.x, band.y, band.width, band.height);
                      ctx.closePath();
                    }
                  : diecut
                    ? (ctx) =>
                        roundedLabelPath(
                          ctx,
                          geometry.widthPx,
                          geometry.heightPx,
                          geometry.cornerRadiusPx,
                        )
                    : undefined
            }
          >
            {doc.elements.map((element) => (
              <ElementNode
                key={element.id}
                element={element}
                // Hidden while its DOM editor is open, so the text is not drawn twice.
                hidden={element.id === editingId}
                // While drawing, a stroke that starts on an element must draw,
                // not drag the element along with it; with Space held it pans.
                draggable={!tool && !spaceHeld}
                dispatch={dispatch}
                onSelect={(additive) => {
                  if (spaceHeld) return;
                  dispatch(selectionOnPress(element.id, selectedIds, additive));
                }}
                onTouchSelect={(dragging) => {
                  if (suppressTap.current) return;
                  // Dragging something already selected in multi-select mode
                  // must move it, not toggle it out of the selection.
                  const additive = multiSelect && !(dragging && selectedIds.includes(element.id));
                  dispatch(selectionOnPress(element.id, selectedIds, additive));
                }}
                onEditStart={onEditStart}
                onDragPosition={onDragPosition}
                onDragDone={onDragDone}
              />
            ))}
            {monoImage && (
              <MonoOverlay
                image={monoImage}
                widthPx={geometry.widthPx}
                heightPx={geometry.heightPx}
              />
            )}
          </Group>

          {/* Live preview of the stroke being drawn. Not part of the document,
            so it never enters undo history. */}
          {draft && tool && <DraftPreview tool={tool} points={draft} doc={doc} />}

          {/* Anything that will be clipped on print, outlined so it cannot be
            missed. Drawn above the artwork but below the guides. */}
          {doc.elements
            .filter((element) => clippedIds.includes(element.id))
            .map((element) => {
              const box = boundingBox(element);
              return (
                <Rect
                  key={`clip-${element.id}`}
                  x={box.left}
                  y={box.top}
                  width={box.right - box.left}
                  height={box.bottom - box.top}
                  stroke="#b42318"
                  strokeWidth={2 / scale}
                  dash={[8 / scale, 5 / scale]}
                  listening={false}
                />
              );
            })}

          <ElementWarnings
            elements={doc.elements}
            scale={scale}
            invalidBarcodes={Boolean(monoImage)}
          />

          {marquee && (
            <Rect
              x={Math.min(marquee[0], marquee[2])}
              y={Math.min(marquee[1], marquee[3])}
              width={Math.abs(marquee[2] - marquee[0])}
              height={Math.abs(marquee[3] - marquee[1])}
              fill="rgba(26,115,232,0.08)"
              stroke={SELECTION_COLOR}
              strokeWidth={1 / scale}
              listening={false}
            />
          )}

          {guides.map((guide) => (
            <Line
              key={`${guide.orientation}-${guide.position}`}
              points={
                guide.orientation === "vertical"
                  ? [guide.position, 0, guide.position, geometry.heightPx]
                  : [0, guide.position, geometry.widthPx, guide.position]
              }
              stroke="#e0218a"
              strokeWidth={1 / scale}
              dash={[6 / scale, 4 / scale]}
              listening={false}
            />
          ))}

          {/* With several selected, the Transformer draws one box round them all
            and nothing says which elements are in it. Outline each one too. */}
          {selectedIds.length > 1 &&
            doc.elements
              .filter((element) => selectedIds.includes(element.id))
              .map((element) => (
                <Rect
                  key={`selected-${element.id}`}
                  x={element.x + element.widthPx / 2}
                  y={element.y + element.heightPx / 2}
                  offsetX={element.widthPx / 2}
                  offsetY={element.heightPx / 2}
                  width={element.widthPx}
                  height={element.heightPx}
                  rotation={element.rotation}
                  stroke={SELECTION_COLOR}
                  strokeWidth={1.5 / scale}
                  dash={[4 / scale, 3 / scale]}
                  listening={false}
                />
              ))}

          <Transformer
            ref={transformerRef}
            borderStroke={SELECTION_COLOR}
            anchorStroke={SELECTION_COLOR}
            // While a draw tool is active a stroke that starts on a handle must
            // draw, not resize whatever happens to be selected. Nor resize while
            // Space is held for a pan.
            listening={!tool && !spaceHeld}
            rotateEnabled
            keepRatio={imageLocked}
            shiftBehavior={imageLocked ? "inverted" : "default"}
            // Konva draws the transformer in screen space -- it measures its
            // nodes' absolute rects and ignores the parent's scale -- so these
            // are screen pixels already. Dividing by the zoom here made handles
            // 50 px slabs zoomed out and 1 px specks zoomed in.
            anchorSize={coarse ? touchHandle : HANDLE_SIZE_PX}
            borderStrokeWidth={1}
            anchorStrokeWidth={1}
            anchorCornerRadius={coarse ? 6 : 0}
            // Touch handles sit just outside the box rather than over the
            // content, so a tap or double-tap on a short line of text hits the
            // text, not a handle.
            padding={coarse ? TOUCH_HANDLE_PADDING_PX : 0}
            enabledAnchors={enabledAnchors}
            anchorStyleFunc={coarse ? touchAnchorHit : undefined}
            // Konva places the rotate handle `padding` closer to the box rather
            // than further out; TOUCH_ROTATE_OFFSET_PX allows for that.
            rotateAnchorOffset={coarse ? TOUCH_ROTATE_OFFSET_PX : ROTATE_HANDLE_OFFSET_PX}
            rotationSnaps={freeRotate ? [] : ROTATION_SNAPS}
            rotationSnapTolerance={ROTATION_SNAP_TOLERANCE}
            boundBoxFunc={(oldBox, newBox) => {
              const next =
                imageLocked && !shiftHeld.current
                  ? lockEdgeResize(
                      oldBox,
                      newBox,
                      transformerRef.current?.getActiveAnchor() ?? null,
                    )
                  : newBox;
              return next.width < 10 || next.height < 10 ? oldBox : next;
            }}
          />
        </Group>
      </Layer>
    </Stage>
  );
}

/**
 * The shape currently under the cursor mid-drag.
 *
 * Built through the same constructors the commit path uses, so what you see
 * while dragging is exactly what lands in the document on mouse-up.
 */
function DraftPreview({
  tool,
  points,
  doc,
}: {
  tool: ShapeKind;
  points: number[];
  doc: LabelDocument;
}) {
  const element =
    tool === "rect" || tool === "ellipse"
      ? boxElementFromDrag(doc, tool, points)
      : polylineFromPoints(doc, tool, points);

  if (!element) return null;

  return (
    <Group
      x={element.x + element.widthPx / 2}
      y={element.y + element.heightPx / 2}
      offsetX={element.widthPx / 2}
      offsetY={element.heightPx / 2}
      opacity={0.55}
      listening={false}
    >
      <ShapeNode element={element} />
    </Group>
  );
}

interface ElementNodeProps {
  element: Element;
  /** Hidden while its inline DOM editor is open, to avoid drawing the text twice. */
  hidden?: boolean;
  draggable: boolean;
  dispatch: (action: EditorAction) => void;
  onSelect: (additive: boolean) => void;
  /** Select by touch: a tap, or the start of a finger drag. */
  onTouchSelect: (dragging: boolean) => void;
  onEditStart: (id: string) => void;
  onDragPosition: (moving: Element) => { dx: number; dy: number };
  onDragDone: () => void;
}

function ElementNode({
  element,
  hidden,
  draggable,
  dispatch,
  onSelect,
  onTouchSelect,
  onEditStart,
  onDragPosition,
  onDragDone,
}: ElementNodeProps) {
  // An unrenderable kind is skipped rather than crashing, matching the
  // rasterizer. Every kind is implemented now, so this is belt and braces.
  const content = renderContent(element);
  if (content === null) return null;

  return (
    /*
     * Konva rotates a node about its ORIGIN, but the document model defines
     * rotation about the element's CENTRE (see src/core/document.ts, and the
     * rasterizer which implements it). Reconcile by positioning the group at
     * the element's centre and pushing the origin back out via offset -- then
     * Konva's rotation pivot matches the model's, and the editor is WYSIWYG.
     *
     * The consequence is that node.x()/node.y() report the CENTRE, so every
     * write-back below subtracts half the box again.
     */
    <Group
      visible={!hidden}
      id={element.id}
      x={element.x + element.widthPx / 2}
      y={element.y + element.heightPx / 2}
      offsetX={element.widthPx / 2}
      offsetY={element.heightPx / 2}
      width={element.widthPx}
      height={element.heightPx}
      rotation={element.rotation}
      draggable={draggable}
      onMouseDown={(event) => onSelect(event.evt.shiftKey)}
      onTap={() => onTouchSelect(false)}
      // Also handled on the stage container (see onDoubleClick), which catches
      // the double-clicks this misses; opening the same editor twice is harmless.
      onDblClick={() => {
        if (isTextElement(element)) onEditStart(element.id);
      }}
      onDblTap={() => {
        if (isTextElement(element)) onEditStart(element.id);
      }}
      onDragStart={(event) => {
        if ("touches" in event.evt) onTouchSelect(true);
        else onSelect(event.evt.shiftKey);
        dispatch({ type: "beginGesture" });
      }}
      onDragMove={(event) => {
        const node = event.target;
        const raw = {
          x: Math.round(node.x() - element.widthPx / 2),
          y: Math.round(node.y() - element.heightPx / 2),
        };

        const snap = onDragPosition({ ...element, ...raw });
        const next = { x: raw.x + Math.round(snap.dx), y: raw.y + Math.round(snap.dy) };

        // Move the Konva node too, not just the document. Without this the node
        // sits under the cursor while the document says otherwise, and the
        // element visibly lags or jitters against the snap.
        node.x(next.x + element.widthPx / 2);
        node.y(next.y + element.heightPx / 2);

        dispatch({ type: "update", id: element.id, patch: next, transient: true });
      }}
      onDragEnd={onDragDone}
      onTransformStart={() => dispatch({ type: "beginGesture" })}
      onTransformEnd={(event) => {
        const node = event.target;
        // Konva reports resizes as a scale factor; bake it into the element's
        // dimensions and reset the node's scale so it never compounds.
        const scaleX = node.scaleX();
        const scaleY = node.scaleY();
        node.scaleX(1);
        node.scaleY(1);

        const widthPx = Math.max(10, Math.round(element.widthPx * scaleX));
        const heightPx = Math.max(10, Math.round(element.heightPx * scaleY));
        const resized = {
          // node.x()/y() are the centre (see the offset note above), and the
          // box just changed size, so convert back using the NEW half-extents.
          x: Math.round(node.x() - widthPx / 2),
          y: Math.round(node.y() - heightPx / 2),
          widthPx,
          heightPx,
          rotation: Math.round(node.rotation()),
        };

        // A barcode's bars come in whole dots, so the box settles on the
        // bars the new size draws rather than keeping slack around them.
        const patch = isBarcodeElement(element)
          ? (({ x, y, widthPx, heightPx, rotation }) => ({ x, y, widthPx, heightPx, rotation }))(
              fitBarcodeBox({ ...element, ...resized }),
            )
          : resized;
        dispatch({ type: "update", id: element.id, patch, transient: true });
      }}
    >
      {/*
        Text and images are solid content, so the whole box should be grabbable.
        Shapes deliberately are NOT: a box-wide hit area turns an outline-only
        rectangle into a click sink that swallows every empty-space click inside
        it -- which makes rubber-band selection impossible under a frame or
        background box. Shapes hit-test against their own stroke and fill.
      */}
      {isShapeElement(element) ? null : (
        <Rect width={element.widthPx} height={element.heightPx} fill="transparent" />
      )}
      {content}
    </Group>
  );
}

/** The visual for one element, or null if its kind is not renderable yet. */
function renderContent(element: Element) {
  if (isTextElement(element)) return <TextNode element={element} />;
  if (isShapeElement(element)) return <ShapeNode element={element} />;
  if (isImageElement(element)) return <ImageNode element={element} />;
  if (isBarcodeElement(element)) return <BarcodeNode element={element} />;

  return null;
}

/**
 * The die-cut outline of a rectangular label with rounded corners, built from
 * the same quadratic corners as the rasterizer's clip so the editor hides
 * exactly what the print will lose.
 */
function roundedLabelPath(ctx: Konva.Context, width: number, height: number, radius: number) {
  ctx.beginPath();
  ctx.moveTo(radius, 0);
  ctx.lineTo(width - radius, 0);
  ctx.quadraticCurveTo(width, 0, width, radius);
  ctx.lineTo(width, height - radius);
  ctx.quadraticCurveTo(width, height, width - radius, height);
  ctx.lineTo(radius, height);
  ctx.quadraticCurveTo(0, height, 0, height - radius);
  ctx.lineTo(0, radius);
  ctx.quadraticCurveTo(0, 0, radius, 0);
  ctx.closePath();
}
