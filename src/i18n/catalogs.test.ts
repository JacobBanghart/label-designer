/**
 * Every translation catalog has exactly the English messages, each with the
 * same placeholders. A missing key would show English mid-sentence; an extra
 * one is dead weight or a typo; a renamed placeholder would print nothing
 * where the value belongs.
 */

import { describe, expect, it } from "vite-plus/test";

import { en, enAreas } from "./en/index.ts";
import { messageArgs, parseMessage } from "./format.ts";
import { LOCALES } from "./locales.ts";
import { messageTags } from "./rich.ts";

const files = import.meta.glob<Record<string, string>>("./locales/*.json", {
  eager: true,
  import: "default",
});

const catalogs = new Map(
  Object.entries(files).map(([path, catalog]) => [path.replace(/^.*\/(.+)\.json$/, "$1"), catalog]),
);

function args(pattern: string): Record<string, string> {
  return Object.fromEntries(messageArgs(parseMessage(pattern)));
}

describe("English source catalog", () => {
  it("defines each id in one area only", () => {
    const seen = new Map<string, string>();
    for (const [area, messages] of Object.entries(enAreas)) {
      for (const id of Object.keys(messages)) {
        expect(seen.get(id), `${id} is in both ${seen.get(id)} and ${area}`).toBeUndefined();
        seen.set(id, area);
      }
    }
    expect(seen.size).toBe(Object.keys(en).length);
  });

  it("parses every message", () => {
    for (const [id, pattern] of Object.entries(en)) {
      expect(() => parseMessage(pattern), id).not.toThrow();
    }
  });

  it("keeps each id under its area's prefix", () => {
    for (const [area, messages] of Object.entries(enAreas)) {
      for (const id of Object.keys(messages)) expect(id.startsWith(`${area}.`), id).toBe(true);
    }
  });
});

describe("translation catalogs", () => {
  it("has a catalog for every language and none for an unknown one", () => {
    expect([...catalogs.keys()].sort()).toEqual(LOCALES.filter((l) => l !== "en").sort());
  });

  for (const [locale, catalog] of catalogs) {
    describe(locale, () => {
      it("has every English key", () => {
        const missing = Object.keys(en).filter((id) => !(id in catalog));
        expect(missing).toEqual([]);
      });

      it("has no key English lacks", () => {
        const extra = Object.keys(catalog).filter((id) => !(id in en));
        expect(extra).toEqual([]);
      });

      it("uses the same placeholders as English", () => {
        for (const [id, pattern] of Object.entries(catalog)) {
          const english = (en as Record<string, string>)[id];
          if (english === undefined) continue;
          expect(typeof pattern, id).toBe("string");
          expect(() => parseMessage(pattern), `${locale} ${id}`).not.toThrow();
          expect(args(pattern), `${locale} ${id}`).toEqual(args(english));
          expect(messageTags(pattern), `${locale} ${id} tags`).toEqual(messageTags(english));
        }
      });

      it("leaves no message empty", () => {
        const empty = Object.entries(catalog)
          .filter(([, pattern]) => pattern.trim() === "")
          .map(([id]) => id);
        expect(empty).toEqual([]);
      });
    });
  }
});
