/**
 * The landing page in every language, made at build time from index.html.
 *
 * index.html is the English source. Each translatable piece is marked:
 *
 *   data-i18n="key"          the element's content (may hold inline markup:
 *                            <strong>, <a href="#privacy">, entities)
 *   data-i18n-<attr>="key"   the value of <attr> on the same element
 *                            (content, aria-label, data-label, ...)
 *
 * plus keys read from the WebApplication JSON-LD (ld.*; its featureList as
 * ld.featureList.1, .2, ...). The FAQ's JSON-LD is rebuilt from the
 * translated questions and answers, so the structured data says what the
 * page says.
 *
 * Translations live in src/landing/locales/<locale>.json, key -> text. The
 * build (vite.config.ts) writes /de/index.html etc.; every variant, English
 * included, gets <html lang>, hreflang alternates for all languages plus
 * x-default, a canonical link, og:locale, the language list in the footer,
 * and links to the editor that carry ?lang= so it opens in the same language.
 * The WebApplication JSON-LD gets inLanguage and, with a known origin, its
 * url and image, beside a WebSite block that names the site for search
 * results.
 *
 * Runs in Node (vite.config.ts) and in tests: plain string work, no DOM.
 */

import { landingPath, LOCALE_NAMES, LOCALES, type Locale } from "../i18n/locales.ts";

export type LandingMessages = Readonly<Record<string, string>>;

/** Open Graph's locale names (language_TERRITORY). */
const OG_LOCALE: Readonly<Record<Locale, string>> = {
  en: "en_US",
  de: "de_DE",
  fr: "fr_FR",
  es: "es_LA",
  it: "it_IT",
  nl: "nl_NL",
  "pt-BR": "pt_BR",
  ja: "ja_JP",
  "zh-Hans": "zh_CN",
};

const START_TAG = /<([a-zA-Z][\w-]*)(\s[^<>]*?)?(\/?)>/g;
const MARK = /\sdata-i18n(?:-([\w-]+))?="([^"]+)"/g;

function collapse(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function escapeAttr(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

const ENTITIES: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  rsquo: "’",
  lsquo: "‘",
  rdquo: "”",
  ldquo: "“",
  laquo: "«",
  raquo: "»",
  times: "×",
  rarr: "→",
  hellip: "…",
  mdash: "—",
  ndash: "–",
};

/** HTML as plain text: tags dropped, entities decoded, whitespace collapsed. */
export function htmlToText(html: string): string {
  const text = html
    .replace(/<[^>]*>/g, "")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number(dec)))
    .replace(/&([a-z]+);/gi, (whole, name: string) => ENTITIES[name] ?? whole);
  return collapse(text.replace(/ /g, " "));
}

interface Marked {
  /** Where the start tag begins and ends. */
  start: number;
  tagEnd: number;
  name: string;
  tag: string;
  marks: { attr: string | null; key: string }[];
}

function markedTags(html: string): Marked[] {
  const out: Marked[] = [];
  for (const match of html.matchAll(START_TAG)) {
    const tag = match[0];
    const marks = [...tag.matchAll(MARK)].map((m) => ({ attr: m[1] ?? null, key: m[2]! }));
    if (marks.length === 0) continue;
    out.push({
      start: match.index,
      tagEnd: match.index + tag.length,
      name: match[1]!.toLowerCase(),
      tag,
      marks,
    });
  }
  return out;
}

/** Where the element whose start tag ends at `from` closes: [close start, close end]. */
function closingTag(html: string, name: string, from: number): [number, number] {
  const pattern = new RegExp(`<(/?)${name}(?=[\\s>/])[^>]*>`, "gi");
  pattern.lastIndex = from;
  let depth = 1;
  for (let match = pattern.exec(html); match; match = pattern.exec(html)) {
    if (match[1] === "/") depth--;
    else if (!match[0].endsWith("/>")) depth++;
    if (depth === 0) return [match.index, match.index + match[0].length];
  }
  throw new Error(`Unclosed <${name}> at ${from}`);
}

function attrValue(tag: string, attr: string): string | null {
  const match = new RegExp(`\\s${attr}="([^"]*)"`).exec(tag);
  return match ? match[1]! : null;
}

/** The site's name in search results; also the WebApplication's name. */
const SITE_NAME = "No BS Labels";

function ldBlocks(html: string) {
  return [...html.matchAll(/(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/g)].map(
    (match) => ({
      start: match.index,
      end: match.index + match[0].length,
      open: match[1]!,
      json: JSON.parse(match[2]!) as Record<string, unknown>,
      close: match[3]!,
      indent: /\n(\s*)<\/script>/.exec(match[0])?.[1] ?? "",
    }),
  );
}

const LD_KEYS = {
  "ld.description": "description",
  "ld.operatingSystem": "operatingSystem",
  "ld.browserRequirements": "browserRequirements",
} as const;

/**
 * The English messages of the source page, key -> text. A key used in
 * several places (the "Open the editor" buttons) must say the same in all.
 */
export function landingMessages(html: string): Map<string, string> {
  const out = new Map<string, string>();
  const add = (key: string, text: string) => {
    const before = out.get(key);
    if (before !== undefined && before !== text) {
      throw new Error(`Landing key ${key} has two different texts: "${before}" / "${text}"`);
    }
    out.set(key, text);
  };
  for (const marked of markedTags(html)) {
    for (const { attr, key } of marked.marks) {
      if (attr === null) {
        const [closeStart] = closingTag(html, marked.name, marked.tagEnd);
        // The formatter may break a long link as `<a href="..."\n>text</a\n>`;
        // the message keeps its tags tight.
        add(key, collapse(html.slice(marked.tagEnd, closeStart)).replace(/(<[^<>]*?)\s+>/g, "$1>"));
      } else {
        const value = attrValue(marked.tag, attr);
        if (value === null) throw new Error(`${key}: <${marked.name}> has no ${attr}`);
        add(key, value);
      }
    }
  }
  for (const block of ldBlocks(html)) {
    if (block.json["@type"] !== "WebApplication") continue;
    for (const [key, field] of Object.entries(LD_KEYS)) add(key, String(block.json[field]));
    const features = block.json.featureList;
    if (Array.isArray(features)) {
      features.forEach((feature, index) => add(`ld.featureList.${index + 1}`, String(feature)));
    }
  }
  return out;
}

/**
 * Rewrites the JSON-LD blocks through `edit`, which changes a block's object
 * in place and returns true, or returns false to leave the block as it is.
 */
function editLd(html: string, edit: (json: Record<string, unknown>) => boolean): string {
  let out = html;
  for (const block of ldBlocks(html).reverse()) {
    if (!edit(block.json)) continue;
    const inner = `${block.indent}  ${JSON.stringify(block.json, null, 2).replace(/\n/g, `\n${block.indent}  `)}`;
    out = `${out.slice(0, block.start)}${block.open}\n${inner}\n${block.indent}${block.close}${out.slice(block.end)}`;
  }
  return out;
}

/** Replaces every marked piece with its translation; a missing one stays English. */
function translate(html: string, messages: LandingMessages): string {
  let out = "";
  let at = 0;
  // Innermost-last order is fine: marked elements do not nest.
  for (const marked of markedTags(html)) {
    if (marked.start < at) continue;
    let tag = marked.tag;
    let content: string | null = null;
    for (const { attr, key } of marked.marks) {
      const text = messages[key];
      if (text === undefined) continue;
      if (attr === null) content = text;
      else tag = tag.replace(new RegExp(`(\\s${attr}=")[^"]*"`), `$1${escapeAttr(text)}"`);
    }
    out += html.slice(at, marked.start) + tag;
    at = marked.tagEnd;
    if (content !== null) {
      const [closeStart] = closingTag(html, marked.name, marked.tagEnd);
      out += content;
      at = closeStart;
    }
  }
  out += html.slice(at);

  // Structured data: the app's description, and the FAQ from the page itself.
  const faq: { name: string; text: string }[] = [];
  for (let n = 1; messages[`faq.${n}.q`] !== undefined; n++) {
    faq.push({
      name: htmlToText(messages[`faq.${n}.q`]!),
      text: htmlToText(messages[`faq.${n}.a`] ?? ""),
    });
  }
  return editLd(out, (json) => {
    if (json["@type"] === "WebApplication") {
      for (const [key, field] of Object.entries(LD_KEYS)) {
        if (messages[key] !== undefined) json[field] = messages[key];
      }
      if (Array.isArray(json.featureList)) {
        json.featureList = json.featureList.map(
          (feature, index) => messages[`ld.featureList.${index + 1}`] ?? feature,
        );
      }
      return true;
    }
    if (json["@type"] === "FAQPage" && Array.isArray(json.mainEntity)) {
      json.mainEntity = (json.mainEntity as Record<string, unknown>[]).map((question, index) =>
        faq[index]
          ? {
              ...question,
              name: faq[index].name,
              acceptedAnswer: {
                ...(question.acceptedAnswer as Record<string, unknown>),
                text: faq[index].text,
              },
            }
          : question,
      );
      return true;
    }
    return false;
  });
}

/**
 * The structured data that depends on the variant: the WebApplication's
 * language and, with an origin, its address and picture, plus a WebSite
 * block (search engines take the site's name from it on the home page).
 */
function variantLd(html: string, locale: Locale, origin: string): string {
  let out = editLd(html, (json) => {
    if (json["@type"] !== "WebApplication") return false;
    json.inLanguage = locale;
    if (origin !== "") {
      json.url = `${origin}${landingPath(locale)}`;
      json.image = `${origin}/og.png`;
    }
    return true;
  });
  if (origin !== "") {
    const site = {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: SITE_NAME,
      url: `${origin}/`,
    };
    out = out.replace(/\n(\s*)<\/head>/, (_, indent: string) => {
      const pad = `${indent}  `;
      const json = JSON.stringify(site, null, 2).replace(/\n/g, `\n${pad}  `);
      return `\n${pad}<script type="application/ld+json">\n${pad}  ${json}\n${pad}</script>\n${indent}</head>`;
    });
  }
  return out;
}

/** The language list for the footer: every variant, this one marked current. */
function languageLinks(locale: Locale): string {
  return LOCALES.map((other) => {
    const current = other === locale ? ' aria-current="page"' : "";
    return `<a href="${landingPath(other)}" hreflang="${other}" lang="${other}"${current}>${LOCALE_NAMES[other]}</a>`;
  }).join("\n          ");
}

/**
 * One finished variant of the landing page. `origin` is SITE_ORIGIN (see
 * vite.config.ts); without one, the absolute links search engines need
 * (canonical, hreflang, og:url) are left out, as they were before.
 */
export function landingVariant(
  source: string,
  locale: Locale,
  messages: LandingMessages,
  origin: string,
): string {
  let html = variantLd(locale === "en" ? source : translate(source, messages), locale, origin);
  const path = landingPath(locale);

  html = html.replace(/<html lang="[^"]*"/, `<html lang="${locale}"`);
  // "Translated by AI" belongs on the translations only.
  if (locale === "en") {
    html = html.replace(
      /\n[ \t]*<!--[^>]*?drops it[^>]*?-->\s*<p class="why-langs-note">[\s\S]*?<\/p>/,
      "",
    );
  }
  // The editor opens in the language of the page it was opened from.
  if (locale !== "en") {
    html = html.replace(/href="\/app"/g, `href="/app?lang=${locale}"`);
    html = html.replace(/(<a class="why-brand" href=)"\/"/, `$1"${path}"`);
  }
  html = html.replace(
    /(<nav[^>]*id="why-langs"[^>]*>)\s*<\/nav>/,
    `$1\n          ${languageLinks(locale)}\n        </nav>`,
  );

  const head: string[] = [
    `<meta property="og:locale" content="${OG_LOCALE[locale]}" />`,
    ...LOCALES.filter((other) => other !== locale).map(
      (other) => `<meta property="og:locale:alternate" content="${OG_LOCALE[other]}" />`,
    ),
  ];
  if (origin !== "") {
    head.push(
      `<link rel="canonical" href="${origin}${path}" />`,
      `<meta property="og:url" content="${origin}${path}" />`,
      ...LOCALES.map(
        (other) =>
          `<link rel="alternate" hreflang="${other}" href="${origin}${landingPath(other)}" />`,
      ),
      `<link rel="alternate" hreflang="x-default" href="${origin}/" />`,
    );
  }
  html = html.replace(/\n(\s*)<\/head>/, (_, indent: string) => {
    const pad = `${indent}  `;
    return `\n${pad}${head.join(`\n${pad}`)}\n${indent}</head>`;
  });

  // The markers are for the build only (with the line break before one that
  // sat on a line of its own).
  return html.replace(/\s+data-i18n(?:-[\w-]+)?="[^"]+"/g, "");
}
