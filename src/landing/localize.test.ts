/**
 * The translated landing pages: every catalog has exactly the page's keys,
 * keeps its markup (links, emphasis, placeholders), and the build's output
 * for a language is a complete, cross-linked page.
 */

import { describe, expect, it } from "vite-plus/test";

import source from "../../index.html?raw";
import { LOCALES, type Locale } from "../i18n/locales.ts";
import { htmlToText, landingMessages, landingVariant } from "./localize.ts";

const files = import.meta.glob<Record<string, string>>("./locales/*.json", {
  eager: true,
  import: "default",
});
const catalogs = new Map(
  Object.entries(files).map(([path, catalog]) => [path.replace(/^.*\/(.+)\.json$/, "$1"), catalog]),
);
const english = landingMessages(source);

/** The markup a message carries, in order of tag name, so a translation may move it. */
function markup(text: string): string[] {
  return [...text.matchAll(/<\/?[a-z][^>]*>|\{\w+\}/gi)].map((match) => match[0]).sort();
}

describe("landing source", () => {
  it("marks the page's text for translation", () => {
    expect(english.get("hero.title")).toBe(
      "Free label maker for thermal printers. No account, no ads, no catch.",
    );
    expect(english.get("faq.7.q")).toBe("Do I need to install anything or make an account?");
    expect(english.get("meta.description")).toMatch(/^Free label maker/);
    expect(english.get("ld.browserRequirements")).toBe("Direct USB printing needs Chrome or Edge.");
  });

  // The FAQ's structured data must say what the page says (Google's rule).
  it("has FAQ structured data that matches the page", () => {
    const ld = /"@type": "FAQPage"[\s\S]*?<\/script>/.exec(source)![0];
    for (let n = 1; english.has(`faq.${n}.q`); n++) {
      expect(ld).toContain(JSON.stringify(htmlToText(english.get(`faq.${n}.q`)!)));
      expect(ld).toContain(JSON.stringify(htmlToText(english.get(`faq.${n}.a`)!)));
    }
  });
});

describe("landing catalogs", () => {
  it("has one for every language but English", () => {
    expect([...catalogs.keys()].sort()).toEqual(LOCALES.filter((l) => l !== "en").sort());
  });

  for (const [locale, catalog] of catalogs) {
    describe(locale, () => {
      it("has exactly the page's keys", () => {
        expect(Object.keys(catalog).sort()).toEqual([...english.keys()].sort());
      });

      it("keeps each message's markup and placeholders", () => {
        for (const [key, text] of english) {
          expect(markup(catalog[key] ?? ""), `${locale} ${key}`).toEqual(markup(text));
        }
      });
    });
  }
});

describe("landingVariant", () => {
  const origin = "https://labels.example";
  const messages = Object.fromEntries(english);

  function page(locale: Locale, withOrigin = origin) {
    return landingVariant(source, locale, locale === "en" ? {} : messages, withOrigin);
  }

  it("sets the language and links every variant, plus x-default", () => {
    const html = page("de");
    expect(html).toContain('<html lang="de"');
    for (const locale of LOCALES) {
      const path = locale === "en" ? "/" : `/${locale.toLowerCase()}/`;
      expect(html).toContain(
        `<link rel="alternate" hreflang="${locale}" href="${origin}${path}" />`,
      );
      expect(html).toContain(`<a href="${path}" hreflang="${locale}" lang="${locale}"`);
    }
    expect(html).toContain(`<link rel="alternate" hreflang="x-default" href="${origin}/" />`);
    expect(html).toContain(`<link rel="canonical" href="${origin}/de/" />`);
    expect(html).toContain('<a href="/de/" hreflang="de" lang="de" aria-current="page">');
  });

  it("opens the editor in the page's language", () => {
    expect(page("ja")).toContain('href="/app?lang=ja"');
    expect(page("ja")).not.toContain('href="/app"');
    expect(page("en")).toContain('href="/app"');
  });

  it("says a translated page was translated by AI, and the English page doesn't", () => {
    expect(landingVariant(source, "en", {}, origin)).not.toMatch(/why-langs-note|translated by AI/);
    const german = landingVariant(source, "de", catalogs.get("de")!, origin);
    expect(german).toContain('<p class="why-langs-note">');
    expect(german).toContain(catalogs.get("de")!["langs.note"]);
  });

  it("leaves no build markers behind", () => {
    for (const locale of ["en", "fr"] as const) expect(page(locale)).not.toContain("data-i18n");
  });

  it("still loads skip-to-app.js, which returning visitors depend on", () => {
    expect(page("nl")).toContain('<script src="/skip-to-app.js"></script>');
  });

  it("leaves out absolute links when the origin is unknown", () => {
    const html = page("it", "");
    expect(html).not.toContain("canonical");
    expect(html).not.toContain('hreflang="x-default"');
    expect(html).toContain('<a href="/it/" hreflang="it" lang="it" aria-current="page">');
  });

  it("translates text, attributes and structured data", () => {
    const fake = Object.fromEntries([...english].map(([key, text]) => [key, `[${text}]`]));
    const html = landingVariant(source, "es", fake, origin);
    expect(html).toContain(
      "[Free label maker for thermal printers. No account, no ads, no catch.]",
    );
    expect(html).toContain('"[4x6 shipping labels from PDF]"');
    expect(html).toContain('content="[Free label maker');
    expect(html).toContain('aria-label="[On this page]"');
    expect(html).toContain('"name": "[Is No BS Labels really free?]"');
    expect(html).toContain('"browserRequirements": "[Direct USB printing needs Chrome or Edge.]"');
    // Each piece once: no English left beside its translation.
    expect(html).not.toContain(">Open the editor<");
    expect(() =>
      JSON.parse(/"@type": "FAQPage"[\s\S]*?(?=<\/script>)/.exec(html)![0].replace(/^/, "{")),
    ).not.toThrow();
  });
});
