/**
 * The visitor's language choice, kept in this browser like the other UI
 * preferences. With none saved the app follows the browser's languages; a
 * `?lang=` on the address (the translated landing pages link to /app?lang=de)
 * picks the language for that visit without saving it.
 */

import { detectLocale, isLocale, LOCALES, type Locale } from "./locales.ts";

const KEY = "label-designer:locale";

/** The saved choice, or null for "follow the browser". */
export function readLocaleChoice(): Locale | null {
  try {
    const raw = localStorage.getItem(KEY);
    return isLocale(raw) ? raw : null;
  } catch {
    return null;
  }
}

/** Saves a choice; null goes back to following the browser. */
export function saveLocaleChoice(locale: Locale | null): void {
  try {
    if (locale === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, locale);
  } catch {
    // A lost preference is not worth surfacing.
  }
}

/** `?lang=` from an address's query string, when it names a language the app speaks. */
export function langParam(search: string): Locale | null {
  const raw = new URLSearchParams(search).get("lang");
  if (raw === null) return null;
  return isLocale(raw) ? raw : (LOCALE_BY_LOWER.get(raw.toLowerCase()) ?? null);
}

const LOCALE_BY_LOWER = new Map(LOCALES.map((locale) => [locale.toLowerCase(), locale]));

/** The language to start in: the saved choice, else ?lang=, else the browser's. */
export function startLocale(
  saved: Locale | null,
  search: string,
  languages: readonly string[],
): Locale {
  return saved ?? langParam(search) ?? detectLocale(languages);
}
