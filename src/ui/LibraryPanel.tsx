/**
 * The saved-labels list.
 *
 * Switching labels is a destructive-feeling action, so the current design is
 * always written to storage before loading another one -- there is no explicit
 * "save" button to forget to press.
 */

import { useEffect, useRef, useState } from "react";

import type { LabelDocument } from "../core/document.ts";
import { sortedEntries, type Library } from "../storage/library.ts";
import { moveItem } from "./rovingIndex.ts";
import { documentStock, sizeName, supportsOrientation } from "../core/label.ts";
import { DPI } from "../core/units.ts";
import { shapeOf } from "./OrientationToggle.tsx";

/**
 * The stock as a person names it -- '2" x 1" wide' -- never the internal id
 * ("round108") the list used to show. Dimensions are as on screen, so a 4x6
 * turned wide reads 6" x 4" wide.
 */
export function sizeDescription(
  doc: Pick<LabelDocument, "sizeId" | "customSize" | "orientation" | "dpi">,
): string {
  const { cornerRadiusIn, ...stock } = documentStock(doc);
  const name = sizeName(stock, doc.orientation);
  const parts = [supportsOrientation(stock) ? `${name} ${shapeOf(doc, doc.orientation)}` : name];
  if (cornerRadiusIn) parts.push("rounded corners");
  if (doc.dpi !== DPI) parts.push(`${doc.dpi} DPI`);
  return parts.join(", ");
}

interface Props {
  library: Library;
  activeId: string;
  onOpen: (doc: LabelDocument) => void;
  onNew: () => void;
  onDuplicate: () => void;
  onDelete: (id: string) => void;
  onReorder: (ids: string[]) => void;
}

export function LibraryPanel({
  library,
  activeId,
  onOpen,
  onNew,
  onDuplicate,
  onDelete,
  onReorder,
}: Props) {
  const entries = sortedEntries(library);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  /** The label just moved from the keyboard, whose button keeps focus. */
  const movedId = useRef<string | null>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());

  // Reordering moves the focused button in the DOM, which can drop focus.
  useEffect(() => {
    if (!movedId.current) return;
    buttons.current.get(movedId.current)?.focus();
    movedId.current = null;
  });

  /** Alt+Up / Alt+Down: the keyboard's way to reorder. */
  function moveByKeyboard(doc: LabelDocument, delta: number) {
    const next = moveItem(
      entries.map((e) => e.doc.id),
      doc.id,
      delta,
    );
    if (!next) return;
    movedId.current = doc.id;
    onReorder(next);
    setAnnouncement(
      `${doc.name || "Untitled label"} moved to position ${next.indexOf(doc.id) + 1} of ${next.length}`,
    );
  }

  /** Move `draggingId` to sit where `targetId` currently is. */
  function dropOn(targetId: string) {
    if (!draggingId || draggingId === targetId) return;
    const ids = entries.map((e) => e.doc.id);
    const from = ids.indexOf(draggingId);
    const to = ids.indexOf(targetId);
    if (from === -1 || to === -1) return;
    ids.splice(to, 0, ids.splice(from, 1)[0]!);
    onReorder(ids);
  }

  return (
    <div className="library">
      <h2>Labels</h2>

      <div className="field-row">
        <button type="button" onClick={onNew}>
          New
        </button>
        <button type="button" onClick={onDuplicate}>
          Duplicate
        </button>
      </div>

      {entries.length === 0 ? (
        <p className="hint">No saved labels yet.</p>
      ) : (
        <ul className="library-list">
          {entries.map(({ doc, updatedAt }) => (
            <li
              key={doc.id}
              className={[
                doc.id === activeId ? "active" : "",
                doc.id === draggingId ? "dragging" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              draggable
              onDragStart={() => setDraggingId(doc.id)}
              onDragEnd={() => setDraggingId(null)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                dropOn(doc.id);
                setDraggingId(null);
              }}
            >
              <button
                ref={(node) => {
                  if (node) buttons.current.set(doc.id, node);
                  else buttons.current.delete(doc.id);
                }}
                type="button"
                className="open"
                aria-current={doc.id === activeId ? "true" : undefined}
                onClick={() => onOpen(doc)}
                onKeyDown={(event) => {
                  if (!event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) {
                    return;
                  }
                  event.preventDefault();
                  // Arrows would otherwise also nudge the selected element.
                  event.stopPropagation();
                  moveByKeyboard(doc, event.key === "ArrowUp" ? -1 : 1);
                }}
              >
                <span className="name">{doc.name || "Untitled label"}</span>
                <span className="meta">
                  {sizeDescription(doc)} &middot; {doc.elements.length}{" "}
                  {doc.elements.length === 1 ? "element" : "elements"}
                  {updatedAt > 0 && ` · ${relativeTime(updatedAt)}`}
                </span>
              </button>
              <button
                type="button"
                className="remove"
                aria-label={`Delete ${doc.name}`}
                onClick={() => onDelete(doc.id)}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      {entries.length > 1 && <p className="hint">Drag, or press Alt+↑ / Alt+↓, to reorder.</p>}
      <div className="visually-hidden" role="status" aria-live="polite">
        {announcement}
      </div>
    </div>
  );
}

/** Coarse relative time. Precision beyond "which one did I just touch" is noise. */
function relativeTime(epochMillis: number): string {
  const seconds = Math.round((Date.now() - epochMillis) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}
