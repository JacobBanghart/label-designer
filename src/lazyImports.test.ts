/**
 * The PDF libraries are most of the app's JavaScript, and neither is needed to
 * draw a label: pdf.js only for PDF import, pdf-lib only for PDF export. Both
 * are loaded with a dynamic import() so first paint does not wait for them.
 *
 * One stray static import anywhere in the app pulls the whole library back
 * into the entry chunk with no error -- the build just gets bigger. This
 * catches that.
 */

import { describe, expect, it } from "vite-plus/test";

const sources = import.meta.glob<string>(["./**/*.ts", "./**/*.tsx", "!./**/*.test.ts"], {
  query: "?raw",
  import: "default",
  eager: true,
});

const LAZY_ONLY = ["pdf-lib", "pdfjs-dist"];

describe("heavy dependencies stay out of the entry chunk", () => {
  it("scans the app's sources", () => {
    expect(Object.keys(sources).length).toBeGreaterThan(20);
  });

  for (const name of LAZY_ONLY) {
    it(`never imports ${name} statically`, () => {
      const pattern = new RegExp(`^\\s*import\\b[^;]*?from\\s*["']${name}(/[^"']*)?["']`, "m");
      const offenders = Object.entries(sources)
        .filter(([, source]) => pattern.test(source))
        .map(([path]) => path);
      expect(offenders).toEqual([]);
    });
  }
});

describe("the spreadsheet reader loads on demand", () => {
  it("is only ever imported dynamically, outside its own folder", () => {
    const pattern = /^\s*import\b[^;]*?from\s*["'][^"']*spreadsheet\/[^"']*["']/m;
    const offenders = Object.entries(sources)
      .filter(([path]) => !path.includes("/spreadsheet/"))
      .filter(([, source]) => pattern.test(source))
      .map(([path]) => path);
    expect(offenders).toEqual([]);
  });
});

describe("the WebMCP tools load only in a browser that has WebMCP", () => {
  it("are only ever imported dynamically (or for types), outside their own folder", () => {
    const pattern = /^\s*import\s+(?!type\b)[^;]*?from\s*["'][^"']*webmcp\/[^"']*["']/m;
    const offenders = Object.entries(sources)
      .filter(([path]) => !path.includes("/webmcp/"))
      .filter(([, source]) => pattern.test(source))
      .map(([path]) => path);
    expect(offenders).toEqual([]);
  });
});
