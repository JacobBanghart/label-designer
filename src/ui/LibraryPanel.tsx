/**
 * The saved-labels list, in the sidebar's Labels tab.
 *
 * Switching labels is a destructive-feeling action, so the current design is
 * always written to storage before loading another one -- there is no explicit
 * "save" button to forget to press.
 *
 * It used to sit under the inspector in the Design tab, which put it below the
 * fold whenever anything was selected: switching or duplicating a label meant
 * deselecting first. A tab of its own is always one click (or the header's
 * Labels menu) away.
 */

import { useEffect, useRef, useState } from "react";

import type { LabelDocument } from "../core/document.ts";
import type { Library } from "../storage/library.ts";
import type { TrashItem } from "../storage/trash.ts";
import { moveItem } from "./rovingIndex.ts";
import { LibraryThumb } from "./LibraryThumb.tsx";
import { thumbKey } from "./thumbnails.ts";
import { useCoarsePointer } from "./useCoarsePointer.ts";
import { MoveButtons } from "./MoveButtons.tsx";
import { reorderHint, rowMoves } from "./reorderMoves.ts";
import {
  elementCount,
  FILTER_THRESHOLD,
  filterEntries,
  libraryRows,
  relativeTime,
  rowsWithDeleted,
  type DeletedRow,
  sizeDescription,
  trashMeta,
  UNTITLED,
} from "./libraryModel.ts";

/** Asks the panel to bring part of itself into view and focus it. */
export interface LibraryReveal {
  target: "list" | "trash";
  /** Changes on every request, so asking twice in a row still works. */
  n: number;
}

interface Props {
  library: Library;
  /** The open label, live: its row shows it as it is now, not as last saved. */
  live: LabelDocument;
  trash: readonly TrashItem[];
  onOpen: (doc: LabelDocument) => void;
  onNew: () => void;
  onDuplicate: () => void;
  onDelete: (id: string) => void;
  onReorder: (ids: string[]) => void;
  onRestore: (item: TrashItem) => void;
  /** Undo the last label delete, as its notice and Ctrl+Z do. */
  onUndoDelete?: () => void;
  /** Download every label, its data and the templates as one backup file. */
  onExportAll?: () => void;
  /** Merge a backup file into the library. */
  onImportBackup?: (file: File) => void;
  reveal?: LibraryReveal | null;
}

export function LibraryPanel({
  library,
  live,
  trash,
  onOpen,
  onNew,
  onDuplicate,
  onDelete,
  onReorder,
  onRestore,
  onUndoDelete,
  onExportAll,
  onImportBackup,
  reveal,
}: Props) {
  const all = libraryRows(library, live);
  const [query, setQuery] = useState("");
  // The box goes away again when labels are deleted down to a few; a filter
  // left applied behind it would hide labels with no way to see why.
  const filtering = all.length > FILTER_THRESHOLD && query.trim() !== "";
  const entries = filtering ? filterEntries(all, query) : all;
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [trashOpen, setTrashOpen] = useState(false);
  /** The row just deleted, held until the pointer leaves the list (rowsWithDeleted). */
  const [deleted, setDeleted] = useState<DeletedRow | null>(null);
  const rows = rowsWithDeleted(entries, deleted, filtering);
  /** The label just moved from the keyboard, whose button keeps focus. */
  const movedId = useRef<string | null>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const trashToggle = useRef<HTMLButtonElement>(null);
  const backupInput = useRef<HTMLInputElement>(null);
  /** Touch: Move up / Move down buttons, since drag and Alt+arrows need a mouse and keyboard. */
  const coarse = useCoarsePointer();
  const order = all.map((e) => e.doc.id);

  // Reordering moves the focused button in the DOM, which can drop focus.
  useEffect(() => {
    if (!movedId.current) return;
    buttons.current.get(movedId.current)?.focus();
    movedId.current = null;
  });

  useEffect(() => {
    if (!reveal) return;
    if (reveal.target === "trash") {
      setTrashOpen(true);
      trashToggle.current?.focus();
      trashToggle.current?.scrollIntoView({ block: "nearest" });
    } else {
      buttons.current.get(live.id)?.focus();
    }
    // Only a new request should move focus, not every render of the open label.
  }, [reveal]);

  /** Alt+Up / Alt+Down: the keyboard's way to reorder. */
  function moveByKeyboard(doc: LabelDocument, delta: number, refocusRow = true) {
    const next = moveItem(
      all.map((e) => e.doc.id),
      doc.id,
      delta,
    );
    if (!next) return;
    if (refocusRow) movedId.current = doc.id;
    onReorder(next);
    setAnnouncement(
      `${doc.name || UNTITLED} moved to position ${next.indexOf(doc.id) + 1} of ${next.length}`,
    );
  }

  /** Move `draggingId` to sit where `targetId` currently is. */
  function dropOn(targetId: string) {
    if (!draggingId || draggingId === targetId) return;
    const ids = all.map((e) => e.doc.id);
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

      {all.length > FILTER_THRESHOLD && (
        <input
          type="search"
          className="library-filter"
          value={query}
          placeholder="Filter labels"
          aria-label="Filter labels by name"
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            // Escape clears the filter before it means anything else.
            if (event.key === "Escape" && query) {
              event.preventDefault();
              event.stopPropagation();
              setQuery("");
            }
          }}
        />
      )}

      {all.length === 0 ? (
        <p className="hint">No saved labels yet.</p>
      ) : entries.length === 0 ? (
        <p className="hint">No labels match &ldquo;{query.trim()}&rdquo;.</p>
      ) : (
        <ul
          className="library-list"
          // The held row has done its job once the pointer is elsewhere.
          onPointerLeave={() => setDeleted(null)}
        >
          {rows.map((row) => {
            if (row.kind === "deleted") {
              return (
                <li
                  key={`deleted-${row.row.id}`}
                  className="library-deleted"
                  style={row.row.height ? { height: row.row.height } : undefined}
                >
                  <span className="library-deleted-text">Deleted &ldquo;{row.row.name}&rdquo;</span>
                  {onUndoDelete && (
                    <button
                      type="button"
                      className="link"
                      onClick={() => {
                        setDeleted(null);
                        onUndoDelete();
                      }}
                    >
                      Undo
                    </button>
                  )}
                </li>
              );
            }
            const { doc, updatedAt } = row.entry;
            return (
              <li
                key={doc.id}
                className={[
                  doc.id === live.id ? "active" : "",
                  doc.id === draggingId ? "dragging" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                // A filtered list has gaps, so a drop position in it is ambiguous.
                draggable={!filtering}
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
                  aria-current={doc.id === live.id ? "true" : undefined}
                  onClick={() => onOpen(doc)}
                  onKeyDown={(event) => {
                    if (!event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) {
                      return;
                    }
                    event.preventDefault();
                    // Arrows would otherwise also nudge the selected element.
                    event.stopPropagation();
                    if (filtering) {
                      setAnnouncement("Clear the filter to reorder labels.");
                      return;
                    }
                    moveByKeyboard(doc, event.key === "ArrowUp" ? -1 : 1);
                  }}
                >
                  <LibraryThumb doc={doc} cacheKey={thumbKey(doc, updatedAt)} />
                  <span className="open-text">
                    <span className="name">{doc.name || UNTITLED}</span>
                    <span className="meta">
                      {sizeDescription(doc)} &middot; {elementCount(doc)}
                      {updatedAt > 0 && ` · ${relativeTime(updatedAt)}`}
                    </span>
                  </span>
                </button>
                {coarse && (
                  <MoveButtons
                    name={doc.name || UNTITLED}
                    moves={rowMoves(order, doc.id, filtering)}
                    onMove={(direction) => moveByKeyboard(doc, direction === "up" ? -1 : 1, false)}
                  />
                )}
                <button
                  type="button"
                  className="remove"
                  aria-label={`Delete ${doc.name || UNTITLED}`}
                  title="Delete (kept in Recently deleted)"
                  onClick={(event) => {
                    const index = all.findIndex((e) => e.doc.id === doc.id);
                    // The held row takes exactly this row's height.
                    const height = event.currentTarget.parentElement?.offsetHeight;
                    setDeleted({ id: doc.id, name: doc.name || UNTITLED, index, height });
                    onDelete(doc.id);
                  }}
                >
                  ×
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {all.length > 1 && (
        <p className="hint">
          {filtering ? "Clear the filter to reorder." : reorderHint(coarse, "labels")}
        </p>
      )}
      <div className="visually-hidden" role="status" aria-live="polite">
        {announcement}
      </div>

      <section className="trash" aria-label="Recently deleted labels">
        <button
          ref={trashToggle}
          type="button"
          className="disclosure"
          aria-expanded={trashOpen}
          aria-controls="trash-body"
          onClick={() => setTrashOpen((open) => !open)}
        >
          <span aria-hidden="true" className="disclosure-arrow">
            {trashOpen ? "▾" : "▸"}
          </span>{" "}
          Recently deleted{trash.length > 0 ? ` (${trash.length})` : ""}
        </button>
        {trashOpen && (
          <div id="trash-body">
            {trash.length === 0 ? (
              <p className="hint">Nothing deleted recently.</p>
            ) : (
              <ul className="trash-list">
                {trash.map((item) => (
                  <li key={item.entry.doc.id}>
                    <span className="trash-text">
                      <span className="name">{item.entry.doc.name || UNTITLED}</span>
                      <span className="meta">{trashMeta(item)}</span>
                    </span>
                    <button
                      type="button"
                      aria-label={`Restore ${item.entry.doc.name || UNTITLED}`}
                      onClick={() => {
                        onRestore(item);
                        trashToggle.current?.focus();
                      }}
                    >
                      Restore
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="hint">
              The last 10 deleted labels, with their data. The oldest go first if storage runs
              short.
            </p>
          </div>
        )}
      </section>

      {(onExportAll || onImportBackup) && (
        <section className="backup" aria-labelledby="backup-heading">
          <h3 id="backup-heading">Backup</h3>
          <p className="hint">
            Your labels are kept in this browser only. To move them to another browser, computer or
            web address, export them all here and import the file there.
          </p>
          <div className="backup-actions">
            {onExportAll && (
              <button type="button" onClick={onExportAll}>
                Export all labels
              </button>
            )}
            {onImportBackup && (
              <button type="button" onClick={() => backupInput.current?.click()}>
                Import backup…
              </button>
            )}
          </div>
          {onImportBackup && (
            <input
              ref={backupInput}
              type="file"
              accept=".json,application/json"
              hidden
              aria-hidden="true"
              tabIndex={-1}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                // Cleared so picking the same file again still fires.
                event.currentTarget.value = "";
                if (file) onImportBackup(file);
              }}
            />
          )}
        </section>
      )}
    </div>
  );
}
