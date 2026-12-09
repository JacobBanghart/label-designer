/**
 * Links shared by the editor and the landing page, kept in one place so a URL
 * is changed once.
 */

/**
 * Where "Donate" links go. Empty means no donation page exists yet, and then
 * no donate link or button is drawn anywhere: set it to turn them all on.
 */
export const DONATE_URL: string = "";

/** The source code. */
export const SOURCE_URL = "https://github.com/JacobBanghart/label-designer";

/** The sponsor's site, for the "Hosting sponsored by" line (see hosting.ts). */
export const FERRIX_URL = "https://ferrix.systems";

/**
 * The landing page, and its privacy section. Same origin as the editor, so
 * public/skip-to-app.js sees a same-site visit and stays on the page.
 */
export const LANDING_PATH = "/";
export const PRIVACY_PATH = "/#privacy";

/** The translation catalogs, for "fix a translation" links. */
export const TRANSLATIONS_URL = `${SOURCE_URL}/tree/main/src/i18n/locales`;
