/**
 * Links shared by the editor and the landing page, kept in one place so a URL
 * is changed once.
 */

import { landingPath, type Locale } from "../i18n/locales.ts";

/**
 * Where "Donate" links go. Empty means no donation page exists yet, and then
 * no donate link or button is drawn anywhere: set it to turn them all on.
 */
export const DONATE_URL: string = "https://ko-fi.com/nobslabels";

/** The source code. */
export const SOURCE_URL = "https://github.com/JacobBanghart/label-designer";

/** The sponsor's site, for the "Powered by" credit (see hosting.ts). */
export const FERRIX_URL = "https://ferrix.systems";

/**
 * The landing page in the editor's language, and its privacy section. Same
 * origin as the editor, so public/skip-to-app.js sees a same-site visit and
 * stays on the page.
 */
export function landingPage(locale: Locale): string {
  return landingPath(locale);
}

export function privacyPage(locale: Locale): string {
  return `${landingPath(locale)}#privacy`;
}

/** Where feedback goes on a copy without the survey (feedback.ts). */
export const ISSUES_URL = `${SOURCE_URL}/issues`;

/** The printer report form (a GitHub issue form, .github/ISSUE_TEMPLATE/printer-report.yml). */
export const PRINTER_REPORT_URL = `${SOURCE_URL}/issues/new?template=printer-report.yml`;

/** Every field the anonymous printer stats send, and how to turn them off. */
export const TELEMETRY_DOC_URL = `${SOURCE_URL}/blob/main/docs/telemetry.md`;

/** The translation catalogs, for "fix a translation" links. */
export const TRANSLATIONS_URL = `${SOURCE_URL}/tree/main/src/i18n/locales`;

/**
 * Ferrix's own wordmark (their light-background logo, unaltered apart from
 * size), shown in the "Powered by" credit. The alt text is their brand name.
 */
export const FERRIX_LOGO = {
  src: "/sponsors/ferrix.png",
  alt: "Ferrix Systems",
  width: 226,
  height: 72,
} as const;
