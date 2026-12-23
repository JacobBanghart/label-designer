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

import { useEffect, useRef, useState, type KeyboardEvent } from "react";

import type { LabelDocument } from "../core/document.ts";
import { cloudServiceNames, type CloudSync } from "./useCloudSync.ts";
import type { FolderSync } from "./useFolderSync.ts";
import { useLocale, useT } from "../i18n/react.ts";
import type { Library } from "../storage/library.ts";
import { TRASH_LIMIT, type TrashItem } from "../storage/trash.ts";
import { moveItem } from "./rovingIndex.ts";
import { LibraryThumb } from "./LibraryThumb.tsx";
import { thumbKey } from "./thumbnails.ts";
import { useCoarsePointer } from "./useCoarsePointer.ts";
import { LibraryRowEnd, ReorderToggle } from "./LibraryReorder.tsx";
import { canReorderLabels, reorderHint, reorderModeKey, rowMoves } from "./reorderMoves.ts";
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
  untitledName,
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
  /** Sync with the person's own cloud storage; no services in most builds (src/cloud). */
  cloud?: CloudSync;
  /** Saving to a folder; null where the browser can't (src/cloud/folder.ts). */
  folder?: FolderSync | null;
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
  cloud,
  folder,
  reveal,
}: Props) {
  const t = useT();
  const locale = useLocale();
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
  /** Touch: Reorder is the only way to move a label, since drag and Alt+arrows need a mouse and keyboard. */
  const coarse = useCoarsePointer();
  const order = all.map((e) => e.doc.id);
  const canReorder = canReorderLabels(all.length, filtering);
  const [reorderOn, setReorderOn] = useState(false);
  /** Reorder mode (LibraryReorder.tsx). Leaving the tab unmounts the panel, which ends it. */
  const reordering = reorderOn && canReorder;
  const reorderToggle = useRef<HTMLButtonElement>(null);

  // A filter typed in, or labels gone down to one, ends the mode for good:
  // it should not come back by itself when the filter is cleared.
  useEffect(() => {
    if (reorderOn && !canReorder) setReorderOn(false);
  }, [reorderOn, canReorder]);

  function setReordering(next: boolean, refocusToggle = false) {
    setReorderOn(next);
    setAnnouncement(t(next ? "library.panel.reorderOn" : "library.panel.reorderOff"));
    if (refocusToggle) reorderToggle.current?.focus();
  }

  /** Escape in the list (or on Done) leaves Reorder mode, back on its button. */
  function reorderKeyDown(event: KeyboardEvent) {
    if (reorderModeKey(event.key, reordering) !== "leave") return;
    event.preventDefault();
    // Escape would otherwise also clear the canvas selection.
    event.stopPropagation();
    setReordering(false, true);
  }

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
      t("library.panel.moved", {
        name: doc.name || untitledName(),
        position: next.indexOf(doc.id) + 1,
        total: next.length,
      }),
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
      <div className="panel-head library-head">
        <h2>{t("library.panel.title")}</h2>
        {canReorder && (
          <ReorderToggle
            ref={reorderToggle}
            reordering={reordering}
            onToggle={() => setReordering(!reordering)}
            onKeyDown={reorderKeyDown}
          />
        )}
      </div>

      {/* Off while reordering: a new row would land mid-arrangement. */}
      <div className="field-row">
        <button type="button" onClick={onNew} disabled={reordering}>
          {t("library.panel.new")}
        </button>
        <button type="button" onClick={onDuplicate} disabled={reordering}>
          {t("library.panel.duplicate")}
        </button>
      </div>

      {all.length > FILTER_THRESHOLD && (
        <input
          type="search"
          className="library-filter"
          value={query}
          placeholder={t("library.panel.filter")}
          aria-label={t("library.panel.filterLabel")}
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
        <p className="hint">{t("library.panel.empty")}</p>
      ) : entries.length === 0 ? (
        <p className="hint">{t("library.panel.noMatch", { query: query.trim() })}</p>
      ) : (
        <ul
          className={reordering ? "library-list reordering" : "library-list"}
          // The held row has done its job once the pointer is elsewhere.
          onPointerLeave={() => setDeleted(null)}
          onKeyDown={reorderKeyDown}
        >
          {rows.map((row) => {
            if (row.kind === "deleted") {
              return (
                <li
                  key={`deleted-${row.row.id}`}
                  className="library-deleted"
                  style={row.row.height ? { height: row.row.height } : undefined}
                >
                  <span className="library-deleted-text">
                    {t("library.panel.deleted", { name: row.row.name })}
                  </span>
                  {onUndoDelete && (
                    <button
                      type="button"
                      className="link"
                      onClick={() => {
                        setDeleted(null);
                        onUndoDelete();
                      }}
                    >
                      {t("library.panel.undo")}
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
                      setAnnouncement(t("library.panel.clearFilterToReorderLabels"));
                      return;
                    }
                    moveByKeyboard(doc, event.key === "ArrowUp" ? -1 : 1);
                  }}
                >
                  <LibraryThumb doc={doc} cacheKey={thumbKey(doc, updatedAt)} />
                  <span className="open-text">
                    <span className="name">{doc.name || untitledName()}</span>
                    <span className="meta">
                      {sizeDescription(doc)} &middot; {elementCount(doc)}
                      {updatedAt > 0 && ` · ${relativeTime(updatedAt)}`}
                    </span>
                  </span>
                </button>
                {/* Delete while browsing; Move up / Move down in Reorder mode, so
                    reordering never needs a drag (WCAG 2.5.7). */}
                <LibraryRowEnd
                  reordering={reordering}
                  name={doc.name || untitledName()}
                  moves={rowMoves(order, doc.id, filtering)}
                  onMove={(direction) => moveByKeyboard(doc, direction === "up" ? -1 : 1, false)}
                  onDelete={(event) => {
                    const index = all.findIndex((e) => e.doc.id === doc.id);
                    // The held row takes exactly this row's height.
                    const height = event.currentTarget.parentElement?.offsetHeight;
                    setDeleted({ id: doc.id, name: doc.name || untitledName(), index, height });
                    onDelete(doc.id);
                  }}
                />
              </li>
            );
          })}
        </ul>
      )}
      {all.length > 1 && (
        <p className="hint">
          {filtering
            ? t("library.panel.clearFilterToReorder")
            : reorderHint(coarse, "labels", reordering)}
        </p>
      )}
      <div className="visually-hidden" role="status" aria-live="polite">
        {announcement}
      </div>

      <section className="trash" aria-label={t("library.trash.label")}>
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
          {trash.length > 0
            ? t("library.trash.titleCount", { count: trash.length })
            : t("library.trash.title")}
        </button>
        {trashOpen && (
          <div id="trash-body">
            {trash.length === 0 ? (
              <p className="hint">{t("library.trash.empty")}</p>
            ) : (
              <ul className="trash-list">
                {trash.map((item) => (
                  <li key={item.entry.doc.id}>
                    <span className="trash-text">
                      <span className="name">{item.entry.doc.name || untitledName()}</span>
                      <span className="meta">{trashMeta(item)}</span>
                    </span>
                    <button
                      type="button"
                      aria-label={t("library.trash.restoreNamed", {
                        name: item.entry.doc.name || untitledName(),
                      })}
                      onClick={() => {
                        onRestore(item);
                        trashToggle.current?.focus();
                      }}
                    >
                      {t("library.trash.restore")}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="hint">{t("library.trash.hint", { count: TRASH_LIMIT })}</p>
          </div>
        )}
      </section>

      {(onExportAll || onImportBackup) && (
        <section className="backup" aria-labelledby="backup-heading">
          <h3 id="backup-heading">{t("library.backup.title")}</h3>
          {/* It says the labels are in this browser only, which a folder makes untrue. */}
          {!folder?.folder && <p className="hint">{t("library.backup.hint")}</p>}
          <div className="backup-actions">
            {onExportAll && (
              <button type="button" onClick={onExportAll}>
                {t("library.backup.exportAll")}
              </button>
            )}
            {onImportBackup && (
              <button type="button" onClick={() => backupInput.current?.click()}>
                {t("library.backup.import")}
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
          {folder && <FolderBackup {...folder} />}
          {cloud && cloud.services.length > 0 && (
            <>
              <p className="hint">
                {t("library.cloud.hint", { services: cloudServiceNames(cloud.services, locale) })}
              </p>
              <div className="backup-actions">
                {cloud.services.map((service) => (
                  <button
                    key={service.id}
                    type="button"
                    disabled={cloud.busy}
                    onClick={() => cloud.sync(service)}
                  >
                    {t("library.cloud.sync", { service: service.name })}
                  </button>
                ))}
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}

/** Pick a folder to keep the labels in too, or how that is going. */
function FolderBackup({ folder, state, problem, savedAt, choose, resume, stop }: FolderSync) {
  const t = useT();
  const locale = useLocale();
  if (folder === null) {
    return (
      <div className="backup-folder">
        <p className="hint">{t("library.folder.hint")}</p>
        <div className="backup-actions">
          <button type="button" onClick={choose}>
            {t("library.folder.choose")}
          </button>
        </div>
      </div>
    );
  }
  const time = savedAt?.toLocaleTimeString(locale, { timeStyle: "short" });
  return (
    <div className="backup-folder">
      <p className={state === "on" ? "hint" : "backup-folder-problem"} role="status">
        {state === "paused"
          ? t("library.folder.paused", { folder })
          : (problem ?? t("library.folder.on", { folder }))}
        {state === "on" && time && ` ${t("library.folder.savedAt", { time })}`}
      </p>
      <div className="backup-actions">
        {state !== "on" && (
          <button type="button" onClick={resume}>
            {state === "paused" ? t("library.folder.allow") : t("library.folder.retry")}
          </button>
        )}
        <button type="button" onClick={stop}>
          {t("library.folder.stop")}
        </button>
      </div>
    </div>
  );
}
