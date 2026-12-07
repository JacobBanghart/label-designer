import {
  useCallback,
  useEffect,
  useReducer,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
} from "react";

import {
  clampHeight,
  cycleSnap,
  settleSnap,
  sheetReducer,
  snapHeights,
  stepSnap,
  type SheetSnap,
} from "./bottomSheet.ts";

/** Movement under this many px is a tap on the handle, not a drag. */
const DRAG_SLOP_PX = 6;

export interface BottomSheet {
  snap: SheetSnap;
  /** A finger is moving the sheet: no snap animation, the sheet follows it. */
  dragging: boolean;
  setSnap: (snap: SheetSnap) => void;
  handleProps: {
    onPointerDown: (event: PointerEvent<HTMLButtonElement>) => void;
    onPointerMove: (event: PointerEvent<HTMLButtonElement>) => void;
    onPointerUp: (event: PointerEvent<HTMLButtonElement>) => void;
    onPointerCancel: (event: PointerEvent<HTMLButtonElement>) => void;
    onClick: () => void;
    onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
  };
}

interface Drag {
  pointerId: number;
  startY: number;
  startHeight: number;
  bodyHeight: number;
  moved: boolean;
  /** Recent samples, for the release velocity. */
  samples: { y: number; t: number }[];
}

/**
 * The phone's sidebar as a bottom sheet (see bottomSheet.ts for the snaps).
 *
 * The sheet rises by itself when something is selected, so the inspector has
 * room, and drops back to a peek when the selection is cleared, unless it was
 * moved there by hand. Opening a tab raises a peeking sheet too. The grab
 * handle drags it between snaps, a tap steps it up, and its arrow keys step it
 * either way. Wider layouts ignore the snap (the sheet rules are phone-only CSS).
 */
export function useBottomSheet(
  sheet: RefObject<HTMLElement | null>,
  selectedIds: readonly string[],
  tab: string,
): BottomSheet {
  const [state, dispatch] = useReducer(sheetReducer, { snap: "peek", auto: false });
  const [dragging, setDragging] = useState(false);
  const drag = useRef<Drag | null>(null);
  /** A drag just ended: the click that follows it is not a tap. */
  const suppressClick = useRef(false);

  const previousSelection = useRef(selectedIds);
  useEffect(() => {
    const before = previousSelection.current;
    previousSelection.current = selectedIds;
    if (selectedIds.some((id) => !before.includes(id))) dispatch({ type: "selected" });
    else if (selectedIds.length === 0 && before.length > 0) dispatch({ type: "cleared" });
  }, [selectedIds]);

  const previousTab = useRef(tab);
  useEffect(() => {
    if (previousTab.current === tab) return;
    previousTab.current = tab;
    dispatch({ type: "tab" });
  }, [tab]);

  // A tap on the tab already open raises a peeking sheet too: in a peek the
  // active tab is the obvious thing to tap to see its panel.
  useEffect(() => {
    const element = sheet.current;
    if (!element) return;
    const onClick = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest('[role="tab"]')) {
        dispatch({ type: "tab" });
      }
    };
    // Tabbing into a peeking sheet's panel raises it, so the focused control
    // is not left below the sheet's edge.
    const onFocusIn = (event: FocusEvent) => {
      if (event.target instanceof Element && event.target.closest("#sidebar-panel")) {
        dispatch({ type: "tab" });
      }
    };
    element.addEventListener("click", onClick);
    element.addEventListener("focusin", onFocusIn);
    return () => {
      element.removeEventListener("click", onClick);
      element.removeEventListener("focusin", onFocusIn);
    };
  }, [sheet]);

  const setSnap = useCallback((snap: SheetSnap) => dispatch({ type: "set", snap }), []);

  const end = (event: PointerEvent<HTMLButtonElement>, cancelled: boolean) => {
    const current = drag.current;
    const element = sheet.current;
    if (!current || current.pointerId !== event.pointerId) return;
    drag.current = null;
    setDragging(false);
    if (!element || !current.moved) return;
    // The click a mouse sends right after its drag is not a tap. A finger's
    // drag sends none, so the flag must not outlive this event, or it would
    // swallow the next real press (Enter on the handle, say).
    suppressClick.current = true;
    setTimeout(() => {
      suppressClick.current = false;
    }, 0);
    const heights = snapHeights(current.bodyHeight);
    const height = element.getBoundingClientRect().height;
    const first = current.samples[0];
    const last = current.samples[current.samples.length - 1];
    // Upward is positive: the sheet grows as the finger rises.
    const velocity =
      first && last && last.t > first.t ? (first.y - last.y) / (last.t - first.t) : 0;
    element.style.removeProperty("flex-basis");
    setSnap(cancelled ? state.snap : settleSnap(height, velocity, heights));
  };

  return {
    snap: state.snap,
    dragging,
    setSnap,
    handleProps: {
      onPointerDown(event) {
        const element = sheet.current;
        const body = element?.parentElement;
        if (!element || !body || event.button !== 0) return;
        event.currentTarget.setPointerCapture?.(event.pointerId);
        drag.current = {
          pointerId: event.pointerId,
          startY: event.clientY,
          startHeight: element.getBoundingClientRect().height,
          bodyHeight: body.clientHeight,
          moved: false,
          samples: [{ y: event.clientY, t: event.timeStamp }],
        };
      },
      onPointerMove(event) {
        const current = drag.current;
        const element = sheet.current;
        if (!current || !element || current.pointerId !== event.pointerId) return;
        const dy = event.clientY - current.startY;
        if (!current.moved && Math.abs(dy) < DRAG_SLOP_PX) return;
        if (!current.moved) {
          current.moved = true;
          setDragging(true);
        }
        current.samples.push({ y: event.clientY, t: event.timeStamp });
        // The last tenth of a second says how fast it was let go.
        while (current.samples.length > 2 && event.timeStamp - current.samples[0]!.t > 100) {
          current.samples.shift();
        }
        const height = clampHeight(current.startHeight - dy, snapHeights(current.bodyHeight));
        element.style.flexBasis = `${height}px`;
      },
      onPointerUp: (event) => end(event, false),
      onPointerCancel: (event) => end(event, true),
      onClick() {
        if (suppressClick.current) {
          suppressClick.current = false;
          return;
        }
        setSnap(cycleSnap(state.snap));
      },
      onKeyDown(event) {
        if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
        event.preventDefault();
        // The canvas's arrow keys nudge the selection; these are the sheet's.
        event.stopPropagation();
        setSnap(stepSnap(state.snap, event.key === "ArrowUp" ? 1 : -1));
      },
    },
  };
}
