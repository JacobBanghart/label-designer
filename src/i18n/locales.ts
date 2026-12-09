/**
 * Which languages the app speaks, and which one a visitor gets.
 *
 * Spanish is one catalog tagged plain `es`, written in neutral Latin American
 * Spanish (es-419 vocabulary, no vosotros). It is the only Spanish there is,
 * so it answers every es-* browser, Spain's included; tagging it `es` keeps
 * search engines offering it to all of them (hreflang="es-419" would leave
 * Spain on the English page).
 *
 * Chinese is Simplified only: zh-CN, zh-SG and zh-Hans browsers get it;
 * Traditional (zh-TW, zh-HK, zh-MO, zh-Hant) falls through to the visitor's
 * next language, else English, rather than a script they did not ask for.
 */

export const LOCALES = ["en", "de", "fr", "es", "it", "nl", "pt-BR", "ja", "zh-Hans"] as const;
export type Locale = (typeof LOCALES)[number];

/** Each language in itself, for the picker. */
export const LOCALE_NAMES: Readonly<Record<Locale, string>> = {
  en: "English",
  de: "Deutsch",
  fr: "Français",
  es: "Español",
  it: "Italiano",
  nl: "Nederlands",
  "pt-BR": "Português (Brasil)",
  ja: "日本語",
  "zh-Hans": "简体中文",
};

/** Path segment of each translated landing page (/de/, /pt-br/, ...). */
export function landingPath(locale: Locale): string {
  return locale === "en" ? "/" : `/${locale.toLowerCase()}/`;
}

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

/** Text direction; every language so far is left to right. */
export function localeDir(locale: string): "ltr" | "rtl" {
  return /^(ar|fa|he|ur|ps|yi|dv)\b/i.test(locale) ? "rtl" : "ltr";
}

/** The supported locale for one BCP 47 tag, or null. */
export function matchLocale(tag: string): Locale | null {
  const lower = tag.trim().toLowerCase();
  if (lower === "") return null;
  const exact = LOCALES.find((locale) => locale.toLowerCase() === lower);
  if (exact) return exact;
  const [language, ...rest] = lower.split(/[-_]/);
  switch (language) {
    case "pt":
      return "pt-BR";
    case "zh":
      return rest.some((part) => ["hant", "tw", "hk", "mo"].includes(part)) ? null : "zh-Hans";
    case "en":
    case "de":
    case "fr":
    case "es":
    case "it":
    case "nl":
    case "ja":
      return language;
    default:
      return null;
  }
}

/** The first of the visitor's languages that the app speaks, else English. */
export function detectLocale(languages: readonly string[]): Locale {
  for (const tag of languages) {
    const match = matchLocale(tag);
    if (match) return match;
  }
  return "en";
}

/**
 * Countries that measure labels in inches: the US, plus Liberia and Myanmar,
 * the other two that never went metric. Everyone else starts in millimetres.
 */
const INCH_REGIONS = new Set(["US", "LR", "MM"]);

/**
 * The region a language tag most likely means: the one it names ("en-GB"),
 * else the likeliest for the language ("de" → DE, "en" → US).
 */
export function tagRegion(tag: string): string | null {
  try {
    return new Intl.Locale(tag).maximize().region ?? null;
  } catch {
    return null;
  }
}

/** The display unit a new visitor starts with, from their first language. */
export function defaultUnitFor(languages: readonly string[]): "in" | "mm" {
  const first = languages.find((tag) => tag.trim() !== "");
  if (first === undefined) return "in";
  const region = tagRegion(first);
  return region === null || INCH_REGIONS.has(region) ? "in" : "mm";
}
