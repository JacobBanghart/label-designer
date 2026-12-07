import { describe, expect, it } from "vite-plus/test";

import readme from "../../README.md?raw";
import { keyParts, SHORTCUTS } from "./shortcuts.ts";

/** The rows of the README's "### Keyboard" table, as [keys, action]. */
function readmeRows(): [string, string][] {
  const section = readme.split("### Keyboard")[1]?.split(/\n#/)[0] ?? "";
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
  it("matches the README keyboard table row for row", () => {
    expect(readmeRows()).toEqual(SHORTCUTS.map((s) => [s.keys, s.action]));
  });

  it("splits backticked keys from the surrounding words", () => {
    expect(keyParts("Hold `Alt` while dragging")).toEqual([
      { text: "Hold ", key: false },
      { text: "Alt", key: true },
      { text: " while dragging", key: false },
    ]);
  });
});
