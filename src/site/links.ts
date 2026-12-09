/**
 * Links shared by the editor and the /why page, kept in one place so a URL is
 * changed once.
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

/** The pitch page, and its privacy section. Same origin as the editor. */
export const WHY_PATH = "/why";
export const PRIVACY_PATH = "/why#privacy";
