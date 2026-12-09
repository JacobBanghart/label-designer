/**
 * SITE_NOINDEX (the staging site) must keep every page out of search
 * results, the translated landing pages included, and leave no sitemap.
 */

import { describe, expect, it } from "vite-plus/test";

import source from "../../index.html?raw";
import { LOCALES } from "../i18n/locales.ts";
import { landingMessages, landingVariant } from "./localize.ts";
import { robotsTxt, sitemapXml, withNoindex } from "./seo.ts";

const origin = "https://labels.example";
const catalogs = import.meta.glob<Record<string, string>>("./locales/*.json", {
  eager: true,
  import: "default",
});

describe("SITE_NOINDEX", () => {
  it("puts a robots noindex tag on every landing variant", () => {
    const built = withNoindex(source);
    for (const locale of LOCALES) {
      const messages =
        locale === "en"
          ? {}
          : (catalogs[`./locales/${locale}.json`] ?? Object.fromEntries(landingMessages(source)));
      const html = landingVariant(built, locale, messages, origin);
      expect(html, locale).toContain('<meta name="robots" content="noindex" />');
      expect(html.match(/<meta name="robots"/g), locale).toHaveLength(1);
    }
  });

  it("adds the tag once, inside the head", () => {
    const html = withNoindex(
      withNoindex("<html><head><title>x</title></head><body></body></html>"),
    );
    expect(html.match(/name="robots"/g)).toHaveLength(1);
    expect(html.indexOf('name="robots"')).toBeLessThan(html.indexOf("</head>"));
  });

  it("emits no sitemap and names none in robots.txt", () => {
    expect(sitemapXml(origin, true)).toBeNull();
    expect(robotsTxt(origin, true)).toBe("User-agent: *\nAllow: /\n");
  });
});

describe("indexed builds", () => {
  it("list every landing variant and the editor in the sitemap", () => {
    const sitemap = sitemapXml(origin, false)!;
    expect(sitemap).toContain(`<loc>${origin}/</loc>`);
    expect(sitemap).toContain(`<loc>${origin}/de/</loc>`);
    expect(sitemap).toContain(`<loc>${origin}/zh-hans/</loc>`);
    expect(sitemap).toContain(`<loc>${origin}/app</loc>`);
    expect(robotsTxt(origin, false)).toContain(`Sitemap: ${origin}/sitemap.xml`);
  });

  it("have no sitemap without an origin", () => {
    expect(sitemapXml("", false)).toBeNull();
    expect(robotsTxt("", false)).toBe("User-agent: *\nAllow: /\n");
  });

  it("carry no noindex tag", () => {
    expect(landingVariant(source, "fr", {}, origin)).not.toContain('name="robots"');
  });
});
