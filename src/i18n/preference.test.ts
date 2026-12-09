import { describe, expect, it } from "vite-plus/test";

import { langParam, startLocale } from "./preference.ts";

describe("startLocale", () => {
  it("prefers a saved choice over everything", () => {
    expect(startLocale("ja", "?lang=de", ["fr"])).toBe("ja");
  });

  it("then ?lang=, any case", () => {
    expect(startLocale(null, "?lang=de", ["fr"])).toBe("de");
    expect(startLocale(null, "?lang=pt-br", ["fr"])).toBe("pt-BR");
    expect(startLocale(null, "?lang=zh-hans", [])).toBe("zh-Hans");
  });

  it("then the browser's languages", () => {
    expect(startLocale(null, "", ["nl-BE", "en"])).toBe("nl");
    expect(startLocale(null, "?lang=klingon", ["it"])).toBe("it");
  });

  it("ignores an unknown ?lang=", () => {
    expect(langParam("?lang=xx")).toBeNull();
    expect(langParam("?home")).toBeNull();
  });
});
