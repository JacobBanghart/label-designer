/**
 * Layers: every element on the label, top of the stack first.
 *
 * The canvas only lets you click what is on top, so an element under another,
 * or one too small to hit, could not be picked at all. Each row selects its
 * element (Shift, Ctrl or Cmd adds to the selection), and rows reorder by drag
 * or Alt+Up / Alt+Down -- the same paint-order actions as the inspector's
 * Forward / Backward.
 *
 * Collapsible, and remembered, because it sits above the inspector: on a long
 * label someone working in the inspector may want it out of the way.
 */

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

import type { LabelDocument } from "../core/document.ts";
import { unprintableBandIds } from "../editor/bounds.ts";
import type { EditorAction } from "../editor/store.ts";
import { dropIndex, layerName, layerRows, reorderTargets, type LayerIcon } from "./layers.ts";
import { rovingIndex } from "./rovingIndex.ts";
import { usePersistentFlag } from "./usePersistentFlag.ts";
import { useCoarsePointer } from "./useCoarsePointer.ts";
import { MoveButtons } from "./MoveButtons.tsx";
import { reorderHint, rowMoves } from "./reorderMoves.ts";
import { useT } from "../i18n/react.ts";

interface Props {
  doc: LabelDocument;
  selectedIds: readonly string[];
  clippedIds: readonly string[];
  dispatch: (action: EditorAction) => void;
}

/** Open by default, except where the sidebar is a short panel under the canvas. */
function openByDefault(): boolean {
  try {
    return !window.matchMedia("(max-width: 720px)").matches;
  } catch {
    return true;
  }
}

export function LayersPanel({ doc, selectedIds, clippedIds, dispatch }: Props) {
  const [open, setOpen] = usePersistentFlag("label-designer:layers-open", openByDefault());
  const t = useT();
  // `t` is a dependency so the rows' names follow a change of language.
  const rows = useMemo(
    () => layerRows(doc, selectedIds, clippedIds, unprintableBandIds(doc)),
    [doc, selectedIds, clippedIds, t],
  );
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  /** The row that holds the list's single tab stop. */
  const [focusId, setFocusId] = useState<string | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  /** A row just moved from the keyboard, whose button keeps focus. */
  const movedId = useRef<string | null>(null);
  /** Touch: Move up / Move down buttons, since drag and Alt+arrows need a mouse and keyboard. */
  const coarse = useCoarsePointer();
  const order = rows.map((row) => row.id);

  const tabStop =
    rows.find((row) => row.id === focusId)?.id ??
    rows.find((row) => row.selected)?.id ??
    rows[0]?.id;

  // Reordering moves the focused button in the DOM, which can drop focus.
  useEffect(() => {
    if (!movedId.current) return;
    buttons.current.get(movedId.current)?.focus();
    movedId.current = null;
  });

  // A selection made on the canvas scrolls its row into the (capped) list,
  // without scrolling the sidebar around it.
  const firstSelected = rows.find((row) => row.selected)?.id;
  useEffect(() => {
    const list = listRef.current;
    const button = firstSelected ? buttons.current.get(firstSelected) : undefined;
    if (!list || !button) return;
    const row = button.parentElement!;
    if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop;
    else if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight;
    }
  }, [firstSelected, open]);

  function pick(id: string, additive: boolean) {
    dispatch(additive ? { type: "toggleSelect", id } : { type: "select", id });
  }

  function reorder(id: string, direction: "forward" | "backward", refocusRow = true) {
    const ids = reorderTargets(id, selectedIds);
    const before = doc.elements;
    dispatch({ type: "reorderMany", ids, direction });
    if (refocusRow) movedId.current = id;
    // Position as the list shows it: 1 is the top of the stack.
    const index = before.findIndex((el) => el.id === id);
    const step = direction === "forward" ? 1 : -1;
    const blocked = direction === "forward" ? index === before.length - 1 : index === 0;
    const label = rows.find((row) => row.id === id)?.label ?? t("inspector.layers.element");
    setAnnouncement(
      blocked
        ? t(
            direction === "forward"
              ? "inspector.layers.alreadyTop"
              : "inspector.layers.alreadyBottom",
            { label },
          )
        : t("inspector.layers.moved", {
            label,
            position: before.length - (index + step),
            count: before.length,
          }),
    );
  }

  function onRowKeyDown(event: KeyboardEvent<HTMLButtonElement>, id: string) {
    if (event.altKey && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
      event.preventDefault();
      // Arrows would otherwise also nudge the selected element.
      event.stopPropagation();
      reorder(id, event.key === "ArrowUp" ? "forward" : "backward");
      return;
    }
    const current = rows.findIndex((row) => row.id === id);
    const next = rovingIndex(current, event.key, rows.length, "vertical");
    if (next === null) return;
    event.preventDefault();
    event.stopPropagation();
    const target = rows[next]!.id;
    setFocusId(target);
    buttons.current.get(target)?.focus();
  }

  function dropOn(targetId: string) {
    if (!draggingId || draggingId === targetId) return;
    const index = dropIndex(rows, targetId);
    if (index !== null) dispatch({ type: "moveTo", id: draggingId, index });
  }

  return (
    <section className="layers" aria-label={t("inspector.layers.title")}>
      <h2>
        <button
          type="button"
          className="disclosure"
          aria-expanded={open}
          aria-controls="layers-body"
          onClick={() => setOpen((value) => !value)}
        >
          <span aria-hidden="true" className="disclosure-arrow">
            {open ? "▾" : "▸"}
          </span>{" "}
          {rows.length > 0
            ? t("inspector.layers.titleCount", { count: rows.length })
            : t("inspector.layers.title")}
        </button>
      </h2>
      {open && (
        <div id="layers-body">
          {rows.length === 0 ? (
            <p className="hint">{t("inspector.layers.empty")}</p>
          ) : (
            <ul className="layer-list" ref={listRef} aria-label={t("inspector.layers.listName")}>
              {rows.map((row) => (
                <li
                  key={row.id}
                  className={[
                    row.selected ? "selected" : "",
                    row.id === draggingId ? "dragging" : "",
                    row.id === dropTargetId && row.id !== draggingId ? "drop-target" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  draggable
                  onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = "move";
                    setDraggingId(row.id);
                  }}
                  onDragEnd={() => {
                    setDraggingId(null);
                    setDropTargetId(null);
                  }}
                  onDragOver={(event) => {
                    if (!draggingId) return;
                    event.preventDefault();
                    setDropTargetId(row.id);
                  }}
                  onDrop={(event) => {
                    event.preventDefault();
                    dropOn(row.id);
                    setDraggingId(null);
                    setDropTargetId(null);
                  }}
                >
                  <button
                    ref={(node) => {
                      if (node) buttons.current.set(row.id, node);
                      else buttons.current.delete(row.id);
                    }}
                    type="button"
                    aria-pressed={row.selected}
                    aria-label={layerName(row)}
                    tabIndex={row.id === tabStop ? 0 : -1}
                    title={row.label}
                    onFocus={() => setFocusId(row.id)}
                    onClick={(event) =>
                      pick(row.id, event.shiftKey || event.ctrlKey || event.metaKey)
                    }
                    onKeyDown={(event) => onRowKeyDown(event, row.id)}
                  >
                    <KindIcon icon={row.icon} />
                    <span className="layer-label">{row.label}</span>
                    {row.clipped && (
                      <span className="layer-flag">
                        {row.unprintable
                          ? t("inspector.layers.cantPrint")
                          : t("inspector.layers.offLabel")}
                      </span>
                    )}
                  </button>
                  {coarse && (
                    <MoveButtons
                      name={row.label}
                      moves={rowMoves(order, row.id)}
                      onMove={(direction) =>
                        reorder(row.id, direction === "up" ? "forward" : "backward", false)
                      }
                    />
                  )}
                </li>
              ))}
            </ul>
          )}
          {rows.length > 1 && <p className="hint">{reorderHint(coarse, "layers")}</p>}
        </div>
      )}
      <div className="visually-hidden" role="status" aria-live="polite">
        {announcement}
      </div>
    </section>
  );
}

/** A 16px line icon per kind. Decorative: the row's name says the kind. */
function KindIcon({ icon }: { icon: LayerIcon }) {
  return (
    <svg
      className="layer-icon"
      viewBox="0 0 16 16"
      width="16"
      height="16"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {ICON_PATHS[icon]}
    </svg>
  );
}

const ICON_PATHS: Record<LayerIcon, ReactNode> = {
  text: <path d="M3 4V2.5h10V4M8 2.5v11M6 13.5h4" />,
  rect: <rect x="2.5" y="3.5" width="11" height="9" rx="1" />,
  ellipse: <ellipse cx="8" cy="8" rx="5.5" ry="4.5" />,
  line: <path d="M3 13 13 3" />,
  arrow: <path d="M3 13 13 3M7.5 3H13v5.5" />,
  freehand: <path d="M2.5 11.5c1.5-4 3-4.5 4-2s2 2.5 3.5-1 2.5-4 3.5-3" />,
  image: (
    <>
      <rect x="2.5" y="3" width="11" height="10" rx="1" />
      <path d="m3 12 3.5-4 2.5 3 1.5-1.5L13 12" />
      <circle cx="10.5" cy="6" r="1" />
    </>
  ),
  barcode: <path d="M3 3v10M5.5 3v10M7 3v10M9.5 3v10M11 3v10M13 3v10" />,
  qr: (
    <>
      <rect x="2.5" y="2.5" width="4" height="4" />
      <rect x="9.5" y="2.5" width="4" height="4" />
      <rect x="2.5" y="9.5" width="4" height="4" />
      <path d="M9.5 9.5h1.5v1.5M13.5 9.5v4h-4" />
    </>
  ),
};
