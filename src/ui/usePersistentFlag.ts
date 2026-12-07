/**
 * A boolean view preference that survives a reload.
 *
 * Per browser, like the display unit: a way of looking at labels, not part of
 * any label. Storage being unavailable just means the default every time.
 */

import { useEffect, useState } from "react";

/** The stored flag, or `fallback` when unset, unreadable or not a flag. */
export function readFlag(
  key: string,
  fallback: boolean,
  storage: Pick<Storage, "getItem"> | null = globalThis.localStorage ?? null,
): boolean {
  try {
    const raw = storage?.getItem(key) ?? null;
    return raw === "1" ? true : raw === "0" ? false : fallback;
  } catch {
    return fallback;
  }
}

export function usePersistentFlag(
  key: string,
  fallback: boolean,
): [boolean, (update: boolean | ((previous: boolean) => boolean)) => void] {
  const [value, setValue] = useState(() => readFlag(key, fallback));

  useEffect(() => {
    try {
      localStorage.setItem(key, value ? "1" : "0");
    } catch {
      // A lost preference is not worth surfacing.
    }
  }, [key, value]);

  return [value, setValue];
}
