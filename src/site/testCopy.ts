/**
 * A test copy of the app (the staging site) says so and points to the real
 * site. The build sets the real site's origin from SITE_LIVE_ORIGIN
 * (vite.config.ts); every other build leaves it empty and shows nothing.
 *
 * Saved labels live in the browser per site, so they don't follow anyone to
 * the real site: the editor's bar offers the backup file that moves them.
 */

import type { Locale } from "../i18n/locales.ts";

export const LIVE_ORIGIN: string = __LIVE_ORIGIN__;

/** The editor on the real site, in the same language, or null on a real build. */
export function liveEditorUrl(locale: Locale, origin: string = LIVE_ORIGIN): string | null {
  if (origin === "") return null;
  return locale === "en" ? `${origin}/app` : `${origin}/app?lang=${locale}`;
}
