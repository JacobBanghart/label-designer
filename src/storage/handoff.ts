/**
 * Carries files dropped on the landing page (/) into the editor (/app).
 *
 * They are separate pages, and a page cannot pass a file to the next one, so
 * the landing page keeps a copy in this browser's IndexedDB, opens the editor
 * at /app#file, and the editor takes the copy: reading it deletes it. Nothing
 * leaves the computer. A copy the editor never came for (the tab was closed
 * on the way) is replaced by the next drop.
 *
 * Shared by both pages, so it imports nothing from either.
 */

/** The fragment that tells the editor files are waiting. */
export const HANDOFF_HASH = "#file";

const DATABASE = "label-designer:handoff";
const STORE = "files";
const KEY = "dropped";

/** Bytes rather than the File itself: Safari can't store a File in a private window. */
interface StoredFile {
  name: string;
  type: string;
  bytes: ArrayBuffer;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Runs `use` in one transaction, and resolves with its result once that is committed. */
async function inStore<T>(use: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(STORE, "readwrite");
      const request = use(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

/** Keep `files` for the editor. Rejects when one can't be read or the browser won't store them. */
export async function leaveFiles(files: readonly File[]): Promise<void> {
  const stored: StoredFile[] = await Promise.all(
    files.map(async (file) => ({
      name: file.name,
      type: file.type,
      bytes: await file.arrayBuffer(),
    })),
  );
  await inStore((store) => store.put(stored, KEY));
}

/** The files left for the editor, which are deleted as they are read; none if there aren't any. */
export async function takeFiles(): Promise<File[]> {
  const stored = await inStore<StoredFile[] | undefined>((store) => {
    const request = store.get(KEY) as IDBRequest<StoredFile[] | undefined>;
    store.delete(KEY);
    return request;
  });
  return (stored ?? []).map(({ name, type, bytes }) => new File([bytes], name, { type }));
}
