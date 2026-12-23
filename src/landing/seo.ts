/**
 * The build's search-engine files and tags (vite.config.ts seoPlugin), kept
 * here as plain functions so they are tested without running a build.
 *
 * `origin` is SITE_ORIGIN ("" when unknown); `noindex` is SITE_NOINDEX=1,
 * which keeps a copy (the staging site) out of search results: every page,
 * each translated landing page included, gets a robots noindex tag, and
 * there is no sitemap. Crawling stays allowed on purpose: a crawler has to
 * fetch a page to see its noindex tag.
 *
 * `live` is SITE_LIVE_ORIGIN, the real site's origin when this build is a test
 * copy of it ("" otherwise): the landing page's note saying so (in index.html,
 * hidden) is shown and linked there, or removed from every other build.
 */

import { landingPath, LOCALES } from "../i18n/locales.ts";

/** `html` with a robots noindex tag in its head, unless it has a robots tag already. */
export function withNoindex(html: string): string {
  if (/<meta name="robots"/.test(html)) return html;
  return html.replace("</head>", '  <meta name="robots" content="noindex" />\n  </head>');
}

export function robotsTxt(origin: string, noindex: boolean): string {
  const sitemapLine = origin === "" || noindex ? "" : `\nSitemap: ${origin}/sitemap.xml`;
  return `User-agent: *\nAllow: /${sitemapLine}\n`;
}

/** The sitemap: the landing page in every language, and the editor. Null when there is none. */
export function sitemapXml(origin: string, noindex: boolean): string | null {
  if (origin === "" || noindex) return null;
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...LOCALES.map((locale) => `  <url><loc>${origin}${landingPath(locale)}</loc></url>`),
    `  <url><loc>${origin}/app</loc></url>`,
    "</urlset>",
    "",
  ].join("\n");
}

/** The landing page's test-copy note, as written in index.html. */
const TEST_COPY_NOTE =
  /\n[ \t]*<!--(?:(?!-->)[\s\S])*SITE_LIVE_ORIGIN[\s\S]*?-->|\n[ \t]*<p class="why-test-copy"[\s\S]*?<\/p>/g;

/** Stands for the landing page's own path in the test-copy link until liveLink() fills it in. */
const LIVE_PAGE = "__LIVE_PAGE__";

/**
 * Shows the test-copy note, pointing at `live`, or removes it (and the
 * comment about it) when there is no real site. The link still ends in a
 * placeholder for the page's path, since the page is translated after this:
 * liveLink() fills it in per language.
 */
export function withTestCopyNote(html: string, live: string): string {
  if (live === "") return html.replace(TEST_COPY_NOTE, "");
  const host = new URL(live).host;
  return html.replace(
    /<p class="why-test-copy"([^>]*?) hidden>([\s\S]*?)<\/p>/,
    (_, attrs: string, body: string) => {
      const filled = body
        .replace(`href="${LIVE_PAGE}"`, `href="${live}${LIVE_PAGE}"`)
        .replace("__LIVE_HOST__", host);
      return `<p class="why-test-copy"${attrs}>${filled}</p>`;
    },
  );
}

/**
 * The landing page's items about the anonymous printer stats come in pairs:
 * `data-telemetry="on"` says what is sent and how to turn it off,
 * `data-telemetry="off"` says nothing is. Keeps the ones for this build
 * (SITE_TELEMETRY) and drops the others, so no copy of the site claims to
 * send stats it doesn't, or claims to send none when it does. Neither names
 * the official site: a self-hoster who turns the stats on is "this site".
 */
export function withTelemetryCopy(html: string, on: boolean): string {
  return html.replace(
    /\n[ \t]*<(li|p)\b([^>]*?)\sdata-telemetry="(on|off)"([^>]*)>[\s\S]*?<\/\1>/g,
    (whole, _tag: string, _before: string, which: string) =>
      (which === "on") === on ? whole.replace(/\sdata-telemetry="(?:on|off)"/, "") : "",
  );
}

/**
 * The paragraph about PostHog's feedback form (`data-survey="on"`): kept only
 * in a build whose Feedback button opens it (SITE_SURVEY).
 */
export function withSurveyCopy(html: string, on: boolean): string {
  return optionalParagraph(html, "data-survey", on);
}

/** The paragraph about syncing with Google Drive or Dropbox (`data-cloud="on"`), likewise. */
export function withCloudCopy(html: string, on: boolean): string {
  return optionalParagraph(html, "data-cloud", on);
}

function optionalParagraph(html: string, mark: string, on: boolean): string {
  const paragraph = new RegExp(`\\n[ \\t]*<p\\b[^>]*?\\s${mark}="on"[^>]*>[\\s\\S]*?</p>`, "g");
  return html.replace(paragraph, (whole) => (on ? whole.replace(` ${mark}="on"`, "") : ""));
}

/** Points a variant's test-copy link at the same page, in the same language, on the real site. */
export function liveLink(html: string, path: string): string {
  return html.replaceAll(LIVE_PAGE, path);
}
