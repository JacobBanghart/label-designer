/**
 * The canvas's context menu: Duplicate, Copy, Bring forward, Send back, Move
 * onto label and Delete for the selection.
 *
 * Opened by a right-click on an element that does not move (a right-DRAG still
 * pans the view), or from the keyboard with Shift+F10 or the Menu key while the
 * canvas has focus. It follows the WAI-ARIA menu pattern, as the toolbar menus
 * do: focus moves into it, Up/Down/Home/End move through it, Escape closes it
 * and returns focus to the canvas, Tab closes it and moves on.
 */

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type RefObject,
} from "react";

import type { LabelDocument } from "../core/document.ts";
import { serializeClip, setClipboard } from "../editor/clipboard.ts";
import { boundingBox } from "../editor/snapping.ts";
import type { EditorAction } from "../editor/store.ts";
import { useT } from "../i18n/react.ts";
import {
  contextMenuItems,
  pointAnchor,
  selectionAnchor,
  type ContextCommand,
  type ContextItem,
} from "./contextMenu.ts";
import { placeMenu } from "./menuPlacement.ts";
import { rovingIndex } from "./rovingIndex.ts";

interface Options {
  doc: LabelDocument;
  selectedIds: readonly string[];
  clippedIds: readonly string[];
  dispatch: (action: EditorAction) => void;
  /** The focusable canvas wrapper: keyboard opening and focus return. */
  canvasRef: RefObject<HTMLDivElement | null>;
  /** Label px to screen px, for placing a keyboard-opened menu at the selection. */
  scale: number;
  offsetX: number;
  offsetY: number;
}

export function useCanvasContextMenu({
  doc,
  selectedIds,
  clippedIds,
  dispatch,
  canvasRef,
  scale,
  offsetX,
  offsetY,
}: Options) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);

  /** Right-click without a drag, at a screen point, on `hitId` (null: empty space). */
  const openAtPointer = useCallback(
    (x: number, y: number, hitId: string | null) => {
      if (hitId === null) return;
      // A right-click on an unselected element acts on that element, as
      // everywhere else; on one already selected, on the whole selection.
      if (!selectedIds.includes(hitId)) dispatch({ type: "select", id: hitId });
      setAt({ x, y });
    },
    [dispatch, selectedIds],
  );

  // The latest view for the keyboard listener, without re-subscribing on every pan.
  const latest = useRef({ doc, selectedIds, scale, offsetX, offsetY });
  latest.current = { doc, selectedIds, scale, offsetX, offsetY };

  useEffect(() => {
    const openFromKeyboard = () => {
      const canvas = canvasRef.current;
      const { doc, selectedIds, scale, offsetX, offsetY } = latest.current;
      const selected = doc.elements.filter((el) => selectedIds.includes(el.id));
      if (!canvas || selected.length === 0) return false;
      const boxes = selected.map((el) => boundingBox(el));
      const rect = canvas.getBoundingClientRect();
      setAt(
        selectionAnchor(
          {
            left: Math.min(...boxes.map((b) => b.left)),
            top: Math.min(...boxes.map((b) => b.top)),
            right: Math.max(...boxes.map((b) => b.right)),
            bottom: Math.max(...boxes.map((b) => b.bottom)),
          },
          { originX: rect.left, originY: rect.top, scale, offsetX, offsetY },
        ),
      );
      return true;
    };
    const canvasFocused = () => {
      const active = document.activeElement;
      return active === canvasRef.current || active === document.body || active === null;
    };
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      const menuKey =
        event.key === "ContextMenu" ||
        (event.key === "F10" && event.shiftKey && !event.ctrlKey && !event.metaKey);
      if (!menuKey || !canvasFocused()) return;
      if (openFromKeyboard()) event.preventDefault();
    };
    // The Menu key also sends a contextmenu event to the focused canvas; the
    // browser's own menu has nothing for a bitmap, so it never shows there.
    const onContextMenu = (event: MouseEvent) => {
      if (event.target !== canvasRef.current) return;
      event.preventDefault();
      openFromKeyboard();
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("contextmenu", onContextMenu);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("contextmenu", onContextMenu);
    };
  }, [canvasRef]);

  const items = at ? contextMenuItems(doc, selectedIds, clippedIds) : [];
  // Undo, or a delete elsewhere, can empty the selection under an open menu.
  const open = at !== null && items.length > 0;

  const close = useCallback(
    (refocus: boolean) => {
      setAt(null);
      if (refocus) canvasRef.current?.focus();
    },
    [canvasRef],
  );

  const run = (command: ContextCommand) => {
    const ids = [...selectedIds];
    const selected = doc.elements.filter((el) => ids.includes(el.id));
    switch (command) {
      case "delete":
        dispatch({ type: "remove", ids });
        break;
      case "duplicate":
        dispatch({ type: "duplicate", ids });
        break;
      case "copy":
        setClipboard(selected);
        // Best effort, as Ctrl+C: the in-app copy above is what paste relies on.
        void navigator.clipboard?.writeText(serializeClip(selected)).catch(() => {});
        break;
      case "forward":
      case "backward":
        dispatch({ type: "reorderMany", ids, direction: command });
        break;
      case "onto-label":
        dispatch({ type: "clampIntoBounds", ids: ids.filter((id) => clippedIds.includes(id)) });
        break;
    }
    close(true);
  };

  const element =
    open && at ? <ContextMenu at={at} items={items} onRun={run} onClose={close} /> : null;
  return { openAtPointer, element };
}

interface MenuProps {
  at: { x: number; y: number };
  items: readonly ContextItem[];
  onRun: (command: ContextCommand) => void;
  onClose: (refocus: boolean) => void;
}

function ContextMenu({ at, items, onRun, onClose }: MenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [position, setPosition] = useState<CSSProperties | null>(null);
  const t = useT();

  // Placed at the pointer, clamped to the screen, before paint (menuPlacement.ts).
  useLayoutEffect(() => {
    const menu = ref.current;
    if (!menu) return;
    const width = menu.offsetWidth;
    const placed = placeMenu(
      pointAnchor(at.x, at.y, width),
      { width, height: menu.scrollHeight },
      { width: window.innerWidth, height: window.innerHeight },
    );
    setPosition({
      position: "fixed",
      left: placed.left,
      top: placed.top,
      right: "auto",
      maxHeight: placed.maxHeight,
    });
  }, [at]);

  useLayoutEffect(() => {
    if (position) itemRefs.current[0]?.focus();
  }, [position]);

  // An outside press, a scroll or a resize closes it, leaving focus alone.
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) onClose(false);
    };
    const dismiss = () => onClose(false);
    document.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("resize", dismiss);
    window.addEventListener("wheel", dismiss, { passive: true });
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("resize", dismiss);
      window.removeEventListener("wheel", dismiss);
    };
  }, [onClose]);

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Tab") {
      onClose(false);
      return;
    }
    // Nothing typed in the menu may reach the editor's shortcuts (Delete,
    // arrows, tool letters). Ctrl/Cmd chords still go through.
    if (!event.ctrlKey && !event.metaKey) event.stopPropagation();
    if (event.key === "Escape" || (event.key === "F10" && event.shiftKey)) {
      event.preventDefault();
      onClose(true);
      return;
    }
    const current = itemRefs.current.findIndex((item) => item === document.activeElement);
    const next = rovingIndex(current, event.key, items.length, "vertical");
    if (next !== null) {
      event.preventDefault();
      itemRefs.current[next]?.focus();
    }
  }

  return (
    <div
      ref={ref}
      className="menu-items context-menu"
      role="menu"
      aria-label={t("inspector.menu.name")}
      onKeyDown={onKeyDown}
      onContextMenu={(event) => event.preventDefault()}
      // Hidden for the one layout pass before it has been measured.
      style={
        position ?? { position: "fixed", left: 0, top: 0, right: "auto", visibility: "hidden" }
      }
    >
      {items.map((item, index) => (
        <button
          key={item.id}
          ref={(node) => {
            itemRefs.current[index] = node;
          }}
          type="button"
          role="menuitem"
          tabIndex={-1}
          aria-disabled={item.disabled || undefined}
          aria-keyshortcuts={item.shortcut ? keyShortcut(item.shortcut) : undefined}
          className={item.id === "delete" ? "context-danger" : undefined}
          onClick={() => {
            if (!item.disabled) onRun(item.id);
          }}
        >
          <span className="menu-label">{item.label}</span>
          {item.shortcut && <kbd className="context-shortcut">{shown(item.shortcut)}</kbd>}
        </button>
      ))}
    </div>
  );
}

const MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

/** "Ctrl+D" as this platform writes it: "⌘D" on a Mac. */
function shown(shortcut: string): string {
  return MAC ? shortcut.replace("Ctrl+", "⌘") : shortcut;
}

/** "Ctrl+D" as aria-keyshortcuts wants it: "Control+D" ("Meta+D" on a Mac). */
function keyShortcut(shortcut: string): string {
  return shortcut.replace("Ctrl", MAC ? "Meta" : "Control").replace("Del", "Delete");
}
