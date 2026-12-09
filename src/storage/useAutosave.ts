/**
 * Debounced autosave.
 *
 * Saving on every document change is fine for a few kilobytes of JSON, but a
 * library holding a few image labels is megabytes, and the write path is
 * synchronous: `JSON.parse` + `JSON.stringify` + `localStorage.setItem`.
 * Measured at ~11ms per change against a 2.3MB library, most of it the
 * blocking setItem -- enough to drop frames while typing.
 *
 * Debouncing alone would risk losing the last edits if the tab closes mid-wait,
 * so a pending save is flushed when the page is hidden. `visibilitychange` to
 * hidden is the reliable signal on mobile, where `beforeunload` often never
 * fires.
 */

import { t } from "../i18n/index.ts";
import { useCallback, useEffect, useRef } from "react";

import type { LabelDocument } from "../core/document.ts";

const DEBOUNCE_MS = 400;

export interface AutosaveResult {
  /** Set when the last attempted save failed, e.g. the quota is exhausted. */
  error: string | null;
}

export interface Autosaver<T> {
  /** Remember `value` as the newest unsaved state and (re)start the debounce. */
  schedule(value: T): void;
  /**
   * Write the pending value now, if there is one. False when that write
   * failed -- the caller must not discard the value, it is not saved anywhere.
   */
  flush(): boolean;
  /** Drop the timer without saving. */
  cancel(): void;
}

/**
 * The debounce itself, free of React so it can be tested with fake timers.
 *
 * `flush` matters as much as the debounce: anything that replaces the open
 * document (opening another label, New, Duplicate, importing) must flush first.
 * Otherwise the replacement reschedules the timer with the new document and the
 * last edits to the old one -- anything inside the debounce window -- are never
 * written.
 */
export function createAutosaver<T>(
  save: (value: T) => void,
  onResult: (result: AutosaveResult) => void,
  delayMs = DEBOUNCE_MS,
): Autosaver<T> {
  let pending: { value: T } | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const cancel = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };

  const flush = () => {
    cancel();
    if (!pending) return true;
    const { value } = pending;
    pending = null;
    try {
      save(value);
      onResult({ error: null });
      return true;
    } catch (err) {
      // Still unsaved, so keep it pending: the next flush (switching labels
      // after freeing space, or hiding the page) retries rather than finding
      // nothing to do and letting the document be replaced.
      pending ??= { value };
      onResult({ error: err instanceof Error ? err.message : t("library.storage.saveFailed") });
      return false;
    }
  };

  return {
    schedule(value) {
      pending = { value };
      cancel();
      timer = setTimeout(flush, delayMs);
    },
    flush,
    cancel,
  };
}

/**
 * Autosave `doc` with a debounce, flushing on page hide and unmount.
 *
 * Returns `flush`, which callers must invoke before swapping in a different
 * document -- see createAutosaver -- and whose false result means the current
 * document is not saved and must not be swapped out.
 */
export function useAutosave(
  doc: LabelDocument,
  save: (doc: LabelDocument) => void,
  onResult: (result: AutosaveResult) => void,
): () => boolean {
  // Refs so the saver always sees the newest callbacks without needing to be
  // torn down and rebuilt on every keystroke.
  const saveRef = useRef(save);
  const resultRef = useRef(onResult);
  saveRef.current = save;
  resultRef.current = onResult;

  const saver = useRef<Autosaver<LabelDocument> | null>(null);
  saver.current ??= createAutosaver<LabelDocument>(
    (next) => saveRef.current(next),
    (result) => resultRef.current(result),
  );

  useEffect(() => {
    saver.current?.schedule(doc);
  }, [doc]);

  // Flush on hide, and on unmount, so a debounced edit is never the one lost.
  useEffect(() => {
    const flush = () => saver.current?.flush();
    const onHide = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flush);

    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, []);

  return useCallback(() => saver.current?.flush() ?? true, []);
}
