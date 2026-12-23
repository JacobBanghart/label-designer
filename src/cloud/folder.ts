/**
 * The shared copy in a folder the person picks on their own computer
 * (docs/folder-sync.md). No account and no network: when it is a folder that
 * Google Drive, Dropbox, OneDrive or iCloud syncs, their own program carries
 * the file to the person's other computers.
 *
 * Needs the browser to let a page keep a folder (the File System Access API):
 * Chrome, Edge and others built on Chromium, on a computer.
 */

import { inStore } from "../storage/keyedStore.ts";
import { SHARED_FILE_NAME, StoreError, type SharedStore, type StoreProblem } from "./store.ts";

/** The parts of the API TypeScript's DOM types leave out. */
interface Permissions {
  queryPermission(options: { mode: "readwrite" }): Promise<PermissionState>;
  requestPermission(options: { mode: "readwrite" }): Promise<PermissionState>;
}
export type Folder = FileSystemDirectoryHandle & Permissions;
interface FolderWindow {
  showDirectoryPicker?: (options: {
    id: string;
    mode: "readwrite";
    startIn: "documents";
  }) => Promise<Folder>;
}

/** Phones are left out: their Drive and Dropbox apps keep no folder a browser can reach. */
export function canKeepFolder(page: object, browser: object): boolean {
  const { userAgentData } = browser as { userAgentData?: { mobile?: boolean } };
  return "showDirectoryPicker" in page && userAgentData?.mobile !== true;
}

const DATABASE = "label-designer:folder";
const KEY = "folder";

/** The folder picked in an earlier visit, if any. */
export async function rememberedFolder(): Promise<Folder | null> {
  const folder = await inStore<Folder | undefined>(
    DATABASE,
    (store) => store.get(KEY) as IDBRequest<Folder | undefined>,
  ).catch(() => undefined);
  return folder ?? null;
}

export const rememberFolder = (folder: Folder): Promise<unknown> =>
  inStore(DATABASE, (store) => store.put(folder, KEY));

export const forgetFolder = (): Promise<unknown> => inStore(DATABASE, (store) => store.delete(KEY));

/** Asks for a folder; null when the person closes the dialog. */
export async function pickFolder(): Promise<Folder | null> {
  try {
    return await (window as FolderWindow).showDirectoryPicker!({
      id: "labels",
      mode: "readwrite",
      startIn: "documents",
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return null;
    throw new StoreError("denied");
  }
}

/** Whether the page may use the folder. With `ask`, the browser asks the person if it has to; only in a click. */
export async function mayUse(folder: Folder, ask: boolean): Promise<boolean> {
  const mode = { mode: "readwrite" } as const;
  try {
    if ((await folder.queryPermission(mode)) === "granted") return true;
    return ask && (await folder.requestPermission(mode)) === "granted";
  } catch {
    return false;
  }
}

const PROBLEMS: Readonly<Record<string, StoreProblem>> = {
  NotAllowedError: "denied",
  NotFoundError: "missing",
  QuotaExceededError: "full",
  // Changed since it was opened, or open in another tab.
  NotReadableError: "conflict",
  NoModificationAllowedError: "conflict",
};

const problemOf = (error: unknown): StoreError =>
  error instanceof StoreError
    ? error
    : new StoreError(PROBLEMS[(error as { name?: string } | null)?.name ?? ""] ?? "refused");

async function currentFile(folder: Folder): Promise<File | null> {
  try {
    return await (await folder.getFileHandle(SHARED_FILE_NAME)).getFile();
  } catch (error) {
    // Also what a missing folder says; writing then says so again.
    if ((error as { name?: string }).name === "NotFoundError") return null;
    throw problemOf(error);
  }
}

const versionOf = (file: File): string => `${file.lastModified}:${file.size}`;

/** What tells one state of the file from the next, without reading it. Null when it isn't there. */
export async function folderVersion(folder: Folder): Promise<string | null> {
  const file = await currentFile(folder);
  return file && versionOf(file);
}

export function folderStore(folder: Folder): SharedStore {
  return {
    id: "folder",
    async read() {
      const file = await currentFile(folder);
      if (!file) return null;
      try {
        return { text: await file.text(), version: versionOf(file) };
      } catch (error) {
        throw problemOf(error);
      }
    },
    async write(text, previous) {
      if ((await folderVersion(folder)) !== (previous?.version ?? null)) {
        throw new StoreError("conflict");
      }
      try {
        const handle = await folder.getFileHandle(SHARED_FILE_NAME, { create: true });
        // Written beside the file and swapped in when it closes, so it is never half there.
        const writer = await handle.createWritable();
        await writer.write(text);
        await writer.close();
      } catch (error) {
        throw problemOf(error);
      }
    },
  };
}
