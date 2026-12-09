/**
 * Translations: `t("some.id", { name })` gives the message in the current
 * language.
 *
 * English is the source. It lives in code (src/i18n/en/*.ts), is bundled, and
 * its keys are the typed MessageId union, so a mistyped id fails `vp check`.
 * Every other language is a flat JSON catalog in src/i18n/locales/, loaded on
 * demand as its own chunk; a message missing from it falls back to English.
 * The catalog test (catalogs.test.ts) fails on a missing or extra key or a
 * placeholder that does not match the English.
 *
 * `t` is a plain function, usable outside React (problem lists, transport
 * errors). Components call useT() (react.ts) instead, which re-renders them
 * when the language changes.
 */

import { en, type MessageId } from "./en/index.ts";
import { formatMessage, numberFormat, type MessageParams } from "./format.ts";
import { localeDir, type Locale } from "./locales.ts";

export type { MessageId } from "./en/index.ts";
export type { MessageParams } from "./format.ts";
export * from "./locales.ts";

export type Catalog = Readonly<Partial<Record<MessageId, string>>>;

let current: Locale = "en";
let catalog: Catalog = en;
const listeners = new Set<() => void>();

/** Formats message `id` in the current language. */
export function t(id: MessageId, params?: MessageParams): string {
  const pattern = catalog[id] ?? en[id];
  if (pattern === undefined) return id;
  if (!pattern.includes("{") && !pattern.includes("#")) return pattern;
  try {
    return formatMessage(pattern, params ?? {}, current);
  } catch {
    // A broken translation (the catalog test should have caught it): English.
    return formatMessage(en[id], params ?? {}, current);
  }
}

/** Whether `id` names a message, for ids built at run time. */
export function isMessageId(id: string): id is MessageId {
  return Object.hasOwn(en, id);
}

export function getLocale(): Locale {
  return current;
}

/** Calls `listener` after every change of language. */
export function subscribeLocale(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Loads a language's catalog (its own chunk). English is already here. */
export async function loadCatalog(locale: Locale): Promise<Catalog> {
  if (locale === "en") return en;
  // Imported only here, so code that never switches language (scripts run
  // outside Vite, which has no import.meta.glob) never evaluates it.
  const { loaders } = await import("./loaders.ts");
  const load = loaders[`./locales/${locale}.json`];
  if (!load) throw new Error(`No catalog for ${locale}`);
  return (await load()) as Catalog;
}

/**
 * Switches language: loads its catalog, then re-renders everything that
 * subscribed. `<html lang dir>` follows.
 */
export async function setLocale(locale: Locale): Promise<void> {
  const next = await loadCatalog(locale);
  current = locale;
  catalog = next;
  if (typeof document !== "undefined") {
    document.documentElement.lang = locale;
    document.documentElement.dir = localeDir(locale);
  }
  for (const listener of listeners) listener();
}

/** A number in the current language's format (up to 3 decimals). */
export function formatNumber(value: number): string {
  return numberFormat(current).format(value);
}

/** The current language's decimal separator: "." or ",". */
export function decimalSeparator(locale: string = current): string {
  return (
    new Intl.NumberFormat(locale).formatToParts(1.5).find((part) => part.type === "decimal")
      ?.value ?? "."
  );
}
