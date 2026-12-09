import { describe, expect, it } from "vite-plus/test";

import { defaultUnitFor, detectLocale, landingPath, matchLocale } from "./locales.ts";

describe("detectLocale", () => {
  it("takes the first language the app speaks", () => {
    expect(detectLocale(["sv-SE", "de-AT", "en"])).toBe("de");
    expect(detectLocale(["ja-JP"])).toBe("ja");
  });

  it("maps regional variants to the one catalog there is", () => {
    expect(matchLocale("pt")).toBe("pt-BR");
    expect(matchLocale("pt-PT")).toBe("pt-BR");
    expect(matchLocale("es-MX")).toBe("es");
    expect(matchLocale("es-ES")).toBe("es");
    expect(matchLocale("zh-CN")).toBe("zh-Hans");
    expect(matchLocale("zh-SG")).toBe("zh-Hans");
    expect(matchLocale("zh")).toBe("zh-Hans");
    expect(matchLocale("zh-Hans-CN")).toBe("zh-Hans");
    expect(matchLocale("fr-CA")).toBe("fr");
  });

  it("does not answer Traditional Chinese with Simplified", () => {
    expect(matchLocale("zh-TW")).toBeNull();
    expect(matchLocale("zh-Hant-HK")).toBeNull();
    expect(detectLocale(["zh-TW", "ja"])).toBe("ja");
    expect(detectLocale(["zh-HK"])).toBe("en");
  });

  it("falls back to English", () => {
    expect(detectLocale([])).toBe("en");
    expect(detectLocale(["ko-KR", "ru"])).toBe("en");
  });
});

describe("defaultUnitFor", () => {
  it("uses inches in the US, Liberia and Myanmar", () => {
    expect(defaultUnitFor(["en-US"])).toBe("in");
    expect(defaultUnitFor(["en"])).toBe("in");
    expect(defaultUnitFor(["en-LR"])).toBe("in");
    expect(defaultUnitFor(["my-MM"])).toBe("in");
    expect(defaultUnitFor(["es-US"])).toBe("in");
  });

  it("uses millimetres everywhere else", () => {
    expect(defaultUnitFor(["en-GB"])).toBe("mm");
    expect(defaultUnitFor(["de"])).toBe("mm");
    expect(defaultUnitFor(["ja"])).toBe("mm");
    expect(defaultUnitFor(["en-CA", "fr-CA"])).toBe("mm");
  });

  it("keeps inches when nothing is known", () => {
    expect(defaultUnitFor([])).toBe("in");
  });
});

describe("landingPath", () => {
  it("puts English at / and the rest under a lower-case folder", () => {
    expect(landingPath("en")).toBe("/");
    expect(landingPath("pt-BR")).toBe("/pt-br/");
    expect(landingPath("zh-Hans")).toBe("/zh-hans/");
  });
});
