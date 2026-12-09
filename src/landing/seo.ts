/**
 * The build's search-engine files and tags (vite.config.ts seoPlugin), kept
 * here as plain functions so they are tested without running a build.
 *
 * `origin` is SITE_ORIGIN ("" when unknown); `noindex` is SITE_NOINDEX=1,
 * which keeps a copy (the staging site) out of search results: every page,
 * each translated landing page included, gets a robots noindex tag, and
 * there is no sitemap. Crawling stays allowed on purpose: a crawler has to
 * fetch a page to see its noindex tag.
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
