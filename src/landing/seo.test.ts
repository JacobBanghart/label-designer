/**
 * SITE_NOINDEX (the staging site) must keep every page out of search
 * results, the translated landing pages included, and leave no sitemap.
 * Every landing variant, as built for a known origin, must also be a sound
 * page for search engines: one h1, headings in order, a title and
 * description that fit a result, and structured data that parses.
 */

import { describe, expect, it } from "vite-plus/test";

import source from "../../index.html?raw";
import { landingPath, LOCALES } from "../i18n/locales.ts";
import { htmlToText, landingMessages, landingVariant } from "./localize.ts";
import {
  liveLink,
  robotsTxt,
  sitemapXml,
  withNoindex,
  withCloudCopy,
  withSurveyCopy,
  withTelemetryCopy,
  withTestCopyNote,
} from "./seo.ts";

const origin = "https://labels.example";
const catalogs = import.meta.glob<Record<string, string>>("./locales/*.json", {
  eager: true,
  import: "default",
});

describe("SITE_TELEMETRY", () => {
  const english = landingMessages(source);
  const ON = ["privacy.stats"];
  const OFF = ["privacy.nostats"];

  /** A message as it appears in the built page. */
  const shown = (messages: Record<string, string>, key: string) =>
    htmlToText(messages[key] ?? english.get(key)!).slice(0, 40);

  for (const on of [true, false]) {
    it(`says ${on ? "what is sent" : "nothing is sent"} on every landing variant`, () => {
      const built = withTelemetryCopy(source, on);
      expect(built).not.toContain('data-telemetry="');
      for (const locale of LOCALES) {
        const messages = locale === "en" ? {} : (catalogs[`./locales/${locale}.json`] ?? {});
        const text = htmlToText(landingVariant(built, locale, messages, origin));
        for (const key of on ? ON : OFF)
          expect(text, `${locale} ${key}`).toContain(shown(messages, key));
        for (const key of on ? OFF : ON) {
          expect(text, `${locale} ${key}`).not.toContain(shown(messages, key));
        }
      }
    });
  }

  it("never names the official site as the recipient", () => {
    for (const key of ON) expect(english.get(key)).not.toMatch(/nobslabels/i);
    for (const catalog of Object.values(catalogs)) {
      for (const key of ON) expect(catalog[key]).not.toMatch(/nobslabels/i);
    }
  });

  it("claims no analytics only where none are sent", () => {
    const none = /no usage\s+stats, analytics/;
    expect(htmlToText(withTelemetryCopy(source, false))).toMatch(none);
    expect(htmlToText(withTelemetryCopy(source, true))).not.toMatch(none);
  });

  it("mentions PostHog's form only where Feedback opens it", () => {
    expect(withSurveyCopy(source, true)).toContain("comes from PostHog");
    expect(withSurveyCopy(source, true)).not.toContain('data-survey="on"');
    expect(withSurveyCopy(source, false)).not.toMatch(/<strong>[^<]*PostHog/);
    for (const [path, catalog] of Object.entries(catalogs)) {
      expect(catalog["privacy.survey"], path).toContain("PostHog");
    }
  });

  it("says where Sync sends labels only where it is offered", () => {
    expect(withCloudCopy(source, true)).toContain("<strong>Sync only goes to");
    expect(withCloudCopy(source, true)).not.toContain('data-cloud="on"');
    expect(withCloudCopy(source, false)).not.toMatch(/<p[^>]*>\s*<strong>Sync only/);
    for (const [path, catalog] of Object.entries(catalogs)) {
      expect(catalog["privacy.cloud"], path).toContain("Dropbox");
    }
  });
});

describe("SITE_LIVE_ORIGIN", () => {
  const live = "https://real.example";

  it("shows the test-copy note on every landing variant, linked to the same page", () => {
    const built = withTestCopyNote(source, live);
    for (const locale of LOCALES) {
      const messages = locale === "en" ? {} : (catalogs[`./locales/${locale}.json`] ?? {});
      const html = liveLink(landingVariant(built, locale, messages, origin), landingPath(locale));
      const note = /<p class="why-test-copy"[^>]*>[\s\S]*?<\/p>/.exec(html)![0];
      expect(note, locale).not.toMatch(/\shidden\b/);
      expect(note, locale).toContain(`<a href="${live}${landingPath(locale)}">real.example</a>`);
      expect(html, locale).not.toContain("__LIVE_");
    }
  });

  it("removes the note and its comment from every other build", () => {
    const html = withTestCopyNote(source, "");
    expect(html).not.toContain("why-test-copy");
    expect(html).not.toContain("__LIVE_");
    expect(html).not.toContain("SITE_LIVE_ORIGIN");
    expect(html).toContain("The landing page, served at /.");
  });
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

describe("every landing variant", () => {
  for (const locale of LOCALES) {
    const messages = locale === "en" ? {} : catalogs[`./locales/${locale}.json`]!;
    const html = landingVariant(source, locale, messages, origin);
    const body = html.slice(html.indexOf("<body"));

    describe(locale, () => {
      it("has one h1 and no skipped heading levels", () => {
        const levels = [...body.matchAll(/<h([1-6])[\s>]/g)].map((m) => Number(m[1]));
        expect(levels.filter((level) => level === 1)).toHaveLength(1);
        expect(levels[0]).toBe(1);
        levels.forEach((level, i) => {
          if (i > 0) expect(level, `heading ${i}`).toBeLessThanOrEqual(levels[i - 1]! + 1);
        });
      });

      it("has a title and description that fit a search result", () => {
        const title = htmlToText(/<title>([\s\S]*?)<\/title>/.exec(html)![1]!);
        const description = /<meta\s+name="description"\s+content="([^"]*)"/.exec(html)![1]!;
        expect(title.length, title).toBeGreaterThanOrEqual(20);
        expect(title.length, title).toBeLessThanOrEqual(65);
        expect(description.length, description).toBeGreaterThanOrEqual(40);
        expect(description.length, description).toBeLessThanOrEqual(160);
      });

      it("has structured data that parses and describes this page", () => {
        const blocks = [
          ...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g),
        ].map((m) => JSON.parse(m[1]!) as Record<string, unknown>);
        const byType = new Map(blocks.map((block) => [block["@type"], block]));
        expect([...byType.keys()].sort((a, b) => String(a).localeCompare(String(b)))).toEqual([
          "FAQPage",
          "WebApplication",
          "WebSite",
        ]);
        for (const block of blocks) expect(block["@context"]).toBe("https://schema.org");

        const app = byType.get("WebApplication")!;
        expect(app).toMatchObject({
          name: "No BS Labels",
          applicationCategory: "DesignApplication",
          inLanguage: locale,
          url: `${origin}${landingPath(locale)}`,
          image: `${origin}/og.png`,
          offers: { "@type": "Offer", price: "0" },
        });
        expect(app.operatingSystem).toEqual(expect.any(String));
        expect(app.featureList).toHaveLength(6);
        expect(byType.get("WebSite")).toMatchObject({ name: "No BS Labels", url: `${origin}/` });

        // One question in the data for each one on the page, in its words.
        const questions = [...body.matchAll(/<dt>([\s\S]*?)<\/dt>/g)].map((m) => htmlToText(m[1]!));
        const faq = byType.get("FAQPage")!.mainEntity as { name: string }[];
        expect(faq.map((q) => q.name)).toEqual(questions);
      });

      it("links only to anchors that exist", () => {
        const ids = new Set([...body.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
        for (const [, anchor] of body.matchAll(/\shref="#([^"]+)"/g)) {
          expect(ids.has(anchor), `#${anchor}`).toBe(true);
        }
      });

      it("gives every image alt text and a size", () => {
        for (const [img] of body.matchAll(/<img\s[^>]*>/g)) {
          expect(img).toMatch(/\salt="/);
          expect(img).toMatch(/\swidth="\d+"/);
          expect(img).toMatch(/\sheight="\d+"/);
        }
      });
    });
  }

  it("leaves the site-wide structured data out without an origin", () => {
    const html = landingVariant(source, "en", {}, "");
    expect(html).not.toContain('"WebSite"');
    expect(html).not.toContain('"url"');
    expect(html).toContain('"inLanguage": "en"');
  });
});
