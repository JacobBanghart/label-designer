/** React bindings for src/i18n: components re-render when the language changes. */

import { Fragment, createElement, useSyncExternalStore, type ReactNode } from "react";

import { getLocale, subscribeLocale, t, type Locale } from "./index.ts";
import { richParts } from "./rich.ts";

/** The current language; the component re-renders when it changes. */
export function useLocale(): Locale {
  return useSyncExternalStore(subscribeLocale, getLocale, getLocale);
}

const bound = new Map<Locale, typeof t>();

/**
 * The translate function, bound to the current language: a new function each
 * time the language changes, so memos and effects that list it as a
 * dependency recompute.
 */
export function useT(): typeof t {
  const locale = useLocale();
  let fn = bound.get(locale);
  if (!fn) {
    fn = (id, params) => t(id, params);
    bound.set(locale, fn);
  }
  return fn;
}

/**
 * A formatted message with its <tag>…</tag> chunks rendered by `tags`:
 *
 *   rich(t("print.help", { name }), { link: (text) => <a href={url}>{text}</a> })
 *
 * A tag the caller does not render shows as its plain text.
 */
export function rich(
  message: string,
  tags: Readonly<Record<string, (text: string) => ReactNode>>,
): ReactNode {
  return createElement(
    Fragment,
    null,
    ...richParts(message).map((part, index) =>
      typeof part === "string"
        ? part
        : createElement(Fragment, { key: index }, tags[part.tag]?.(part.text) ?? part.text),
    ),
  );
}
