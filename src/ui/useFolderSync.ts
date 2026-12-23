/**
 * Saving to a folder (src/cloud/folder.ts): once someone picks one, their
 * labels are kept in a file there without being asked again. A sync runs
 * when the editor opens, shortly after a change, when the tab comes back into
 * view, and when the file changes while it is open.
 *
 * The browser may take the permission back between visits. It gives it again
 * only in answer to a click, so until then the state is "paused".
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  canKeepFolder,
  folderStore,
  folderVersion,
  forgetFolder,
  mayUse,
  pickFolder,
  rememberedFolder,
  rememberFolder,
  type Folder,
} from "../cloud/folder.ts";
import type { MergePlan } from "../cloud/merge.ts";
import { StoreError } from "../cloud/store.ts";
import { forgetSync, SharedFileError, syncWith } from "../cloud/sync.ts";
import { t } from "../i18n/index.ts";
import { countAction } from "../site/usageStats.ts";
import { StorageFullError } from "../storage/library.ts";
import type { ToastOptions } from "./Toast.tsx";
import { syncChanges } from "./useCloudSync.ts";

/** From a change to saving it: a few edits go in one write. */
const SAVE_DELAY_MS = 10_000;
/** How often the open tab looks whether the file changed. It reads the file's date, not the file. */
const LOOK_MS = 60_000;

/** What went wrong, for the panel. */
export function folderProblemText(error: unknown, folder: string): string {
  if (error instanceof SharedFileError) {
    return t("library.folder.unreadable", { folder, error: error.message });
  }
  if (error instanceof StorageFullError) return error.message;
  if (error instanceof StoreError && error.problem === "missing") {
    return t("library.folder.missing", { folder });
  }
  return t("library.folder.failed", { folder });
}

interface Options {
  /** Save the newest edits; false when they can't be. */
  flush: () => boolean;
  openId: () => string;
  /** Show what the sync changed in storage. */
  onMerged: (plan: MergePlan) => void;
  notify: (options: ToastOptions) => void;
  /** Changes whenever something was saved in this browser. */
  saved: readonly unknown[];
}

export interface FolderSync {
  /** The folder's name, or null when none is picked. */
  folder: string | null;
  /** "paused": the browser wants to be asked again. */
  state: "on" | "paused" | "problem";
  /** What went wrong, in the "problem" state. */
  problem: string | null;
  savedAt: Date | null;
  choose: () => void;
  /** Allow the folder again, or try again after a problem. */
  resume: () => void;
  stop: () => void;
}

/** Null where the browser can't keep a folder. */
export function useFolderSync(options: Options): FolderSync | null {
  const latest = useRef(options);
  latest.current = options;
  const supported = useMemo(
    () => typeof window !== "undefined" && canKeepFolder(window, navigator),
    [],
  );
  const [folder, setFolder] = useState<Folder | null>(null);
  const [state, setState] = useState<FolderSync["state"]>("on");
  const [problem, setProblem] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  /** The folder in use now, for work that was started for another one. */
  const current = useRef<Folder | null>(null);
  /** The file as the last sync left it. */
  const seen = useRef<string | null>(null);
  /** The problem last shown in a notice. */
  const told = useRef<string | null>(null);

  /** `asked`: in answer to a click, so say that it worked. */
  const sync = useCallback(async (target: Folder, asked = false) => {
    // One tab at a time: they share this browser's labels and what the last sync knew.
    await navigator.locks.request("label-designer:folder", async () => {
      if (current.current !== target) return;
      if (!(await mayUse(target, false))) {
        setState("paused");
        return;
      }
      try {
        const result = await syncWith(
          folderStore(target),
          () =>
            current.current === target && latest.current.flush() ? latest.current.openId() : null,
          (plan) => latest.current.onMerged(plan),
        );
        // Null: the newest edits could not be saved here, which is already on screen.
        if (!result || current.current !== target) return;
        seen.current = await folderVersion(target);
        setState("on");
        setProblem(null);
        told.current = null;
        setSavedAt(new Date());
        const changes = syncChanges(result);
        const { name } = target;
        if (asked) {
          const started = t("library.folder.started", { folder: name });
          latest.current.notify({ message: [started, ...changes].join(" "), durationMs: 8000 });
        } else if (changes.length > 0) {
          const message = [t("library.folder.updated", { folder: name }), ...changes].join(" ");
          latest.current.notify({ message, durationMs: 8000, background: true });
        }
      } catch (error) {
        // Another program is writing the file; the next look finds it settled.
        if (error instanceof StoreError && error.problem === "conflict") return;
        if (error instanceof StoreError && error.problem === "denied") setState("paused");
        else {
          const text = folderProblemText(error, target.name);
          setState("problem");
          setProblem(text);
          // Once, not at every try: it stays in the panel.
          if (told.current !== text) latest.current.notify({ message: text, durationMs: 12_000 });
          told.current = text;
        }
      }
    });
  }, []);

  const use = useCallback((next: Folder | null) => {
    current.current = next;
    seen.current = null;
    told.current = null;
    setFolder(next);
    setSavedAt(null);
    setProblem(null);
    setState("on");
  }, []);

  const resume = useCallback(async () => {
    const target = current.current;
    if (target && (await mayUse(target, true))) await sync(target, true);
  }, [sync]);

  // The folder from an earlier visit.
  useEffect(() => {
    if (!supported) return;
    let gone = false;
    void rememberedFolder().then(async (found) => {
      if (gone || !found || current.current) return;
      use(found);
      if (await mayUse(found, false)) {
        await sync(found);
        return;
      }
      setState("paused");
      latest.current.notify({
        message: t("library.folder.paused", { folder: found.name }),
        action: { label: t("library.folder.allow"), run: () => void resume() },
        durationMs: 20_000,
      });
    });
    return () => {
      gone = true;
    };
  }, [supported, sync, use, resume]);

  const active = folder !== null && state !== "paused";

  // Something was saved here. Not restarted by the next change, so steady work is saved too.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!active || !folder || timer.current !== null) return;
    timer.current = setTimeout(() => {
      timer.current = null;
      void sync(folder);
    }, SAVE_DELAY_MS);
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- `saved` is the point
  }, [active, folder, sync, ...options.saved]);

  useEffect(() => {
    if (!active || !folder) return;
    const look = async () => {
      const version = await folderVersion(folder).catch(() => null);
      if (version !== seen.current) await sync(folder);
    };
    const onVisibility = () => {
      // Leaving: save now, the tab may be about to close. Coming back: see what is new.
      if (document.visibilityState === "hidden") void sync(folder);
      else void look();
    };
    const onFocus = () => void look();
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") void look();
    }, LOOK_MS);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", onFocus);
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = null;
    };
  }, [active, folder, sync]);

  const choose = useCallback(async () => {
    countAction("save_folder");
    try {
      const picked = await pickFolder();
      if (!picked) return;
      forgetSync("folder");
      await rememberFolder(picked);
      use(picked);
      await sync(picked, true);
    } catch {
      latest.current.notify({ message: t("library.folder.notAllowed") });
    }
  }, [sync, use]);

  const stop = useCallback(async () => {
    const name = current.current?.name;
    use(null);
    forgetSync("folder");
    await forgetFolder().catch(() => {});
    if (name) latest.current.notify({ message: t("library.folder.stopped", { folder: name }) });
  }, [use]);

  if (!supported) return null;
  return {
    folder: folder?.name ?? null,
    state,
    problem,
    savedAt,
    choose: () => void choose(),
    resume: () => void resume(),
    stop: () => void stop(),
  };
}
