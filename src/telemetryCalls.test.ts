/**
 * Every place that sends a printer stats event names one from the allowlist,
 * and only through src/ui/printerStats.ts and src/site/usageStats.ts, whose
 * output their own tests check property by property.
 */

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vite-plus/test";

import { EVENT_NAMES } from "./site/telemetryEvents.ts";

function sources(dir: string): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name))
    .map((e) => join(e.parentPath, e.name));
}

const files = sources("src").map((path) => ({ path, text: readFileSync(path, "utf8") }));

describe("printer stats call sites", () => {
  it("send only events on the allowlist", () => {
    const named = files.flatMap(({ path, text }) =>
      [...text.matchAll(/\b(?:track|sendEvent)\(\s*("[^"]*"|[^,)]*)/g)].map((m) => ({
        path,
        arg: m[1]!.trim(),
      })),
    );
    // Prose mentions ("track()"), and the definitions in telemetry.ts, which
    // pass their parameter on.
    const calls = named.filter(
      ({ path, arg }) => arg !== "" && !(path.endsWith("telemetry.ts") && arg === "event"),
    );
    expect(calls.length).toBeGreaterThan(0);
    for (const { path, arg } of calls) {
      expect(arg, `${path}: ${arg}`).toMatch(/^"/);
      expect(EVENT_NAMES, path).toContain(arg.slice(1, -1));
    }
    // And every listed event is really sent somewhere: no dead entries.
    expect(new Set(calls.map(({ arg }) => arg.slice(1, -1)))).toEqual(new Set(EVENT_NAMES));
  });

  it("go through printerStats.ts and usageStats.ts only", () => {
    const importers = files
      .filter(({ text }) =>
        /import\s*\{[^}]*\btrack\b[^}]*\}\s*from\s*"[./]*\/?(?:site\/)?telemetry\.ts"/.test(text),
      )
      .map(({ path }) => path.replaceAll("\\", "/"));
    expect(importers.sort()).toEqual(["src/site/usageStats.ts", "src/ui/printerStats.ts"]);
  });
});
