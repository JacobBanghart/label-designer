import { describe, expect, it } from "vite-plus/test";

import keyboardDoc from "../../docs/keyboard.md?raw";
import { keyParts, SHORTCUTS } from "./shortcuts.ts";

/** The rows of the table in docs/keyboard.md, as [keys, action]. */
function docRows(): [string, string][] {
  const section = keyboardDoc.split("# Keyboard shortcuts")[1]?.split(/\n#/)[0] ?? "";
  return section
    .split("\n")
    .filter((line) => line.startsWith("|"))
    .slice(2) // header and separator
    .map((line) => {
      // Split on unescaped pipes only: "\|" is not used, so a plain split works.
      const cells = line
        .split("|")
        .slice(1, -1)
        .map((cell) => cell.trim());
      return [cells[0]!, cells[1]!];
    });
}

describe("shortcuts", () => {
  it("matches the docs/keyboard.md table row for row", () => {
    expect(docRows()).toEqual(SHORTCUTS.map((s) => [s.keys, s.action]));
  });

  it("splits backticked keys from the surrounding words", () => {
    expect(keyParts("Hold `Alt` while dragging")).toEqual([
      { text: "Hold ", key: false },
      { text: "Alt", key: true },
      { text: " while dragging", key: false },
    ]);
  });
});

/*
 * A translation rewords the words around the keys, never the keys: a
 * translated "Ctrl/Cmd+Z" would name a key that is not on the keyboard, and a
 * lost backtick would show key names as plain text.
 */
describe("translated shortcuts", () => {
  const catalogs = import.meta.glob<Record<string, string>>("../i18n/locales/*.json", {
    eager: true,
    import: "default",
  });
  const keyCaps = (keys: string) => keyParts(keys).filter((part) => part.key);

  it("keeps every key cap in every catalog", () => {
    for (const [path, catalog] of Object.entries(catalogs)) {
      for (const shortcut of SHORTCUTS) {
        const translated = catalog[`canvas.shortcut.${shortcut.id}.keys`];
        if (translated === undefined) continue;
        expect(keyCaps(translated), `${path} ${shortcut.id}`).toEqual(keyCaps(shortcut.keys));
      }
    }
  });
});
