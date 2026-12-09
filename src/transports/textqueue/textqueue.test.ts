import { describe, expect, it } from "vite-plus/test";

import { goldenRaster } from "../../core/fixtures/index.ts";
import { createMonoRaster, setPixel } from "../../core/raster.ts";
import { DEFAULT_ZPL_SETTINGS, zplTextBlocks } from "../../core/zpl.ts";
import { TEXT_QUEUE_LAYOUT, textQueueBlocks, textQueuePageHtml } from "./index.ts";

/** What a text-only driver takes from the page: the text of each <pre>, in order. */
function pageText(html: string): string {
  return [...html.matchAll(/<pre>([^]*?)<\/pre>/g)]
    .map((m) => m[1]!.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&"))
    .join("\n");
}

describe("text queue page", () => {
  it("carries every label's ZPL, with copies as ^PQ rather than repeated pages", () => {
    const a = goldenRaster();
    const b = createMonoRaster(406, 203, 203);
    setPixel(b, 3, 3, true);
    const blocks = textQueueBlocks([a, b], DEFAULT_ZPL_SETTINGS, 2);
    expect(blocks).toEqual([
      ...zplTextBlocks(a, { ...DEFAULT_ZPL_SETTINGS, copies: 2 }, TEXT_QUEUE_LAYOUT),
      ...zplTextBlocks(b, { ...DEFAULT_ZPL_SETTINGS, copies: 2 }, TEXT_QUEUE_LAYOUT),
    ]);
    const text = pageText(textQueuePageHtml(blocks));
    expect(text.match(/\^XA/g)).toHaveLength(2);
    expect(text.match(/\^PQ2/g)).toHaveLength(2);
    // Only line breaks differ from the ZPL itself, and ZPL ignores them.
    expect(text.replace(/\n/g, "")).toBe(blocks.join("").replace(/\n/g, ""));
  });

  it("keeps each block on one page and never lets a line run off it", () => {
    const html = textQueuePageHtml(["^XA\n", "^XZ\n"]);
    expect(html).toContain("break-inside: avoid;");
    expect(html).toContain("white-space: pre-wrap;");
    expect(html).toContain("word-break: break-all;");
    expect(html).not.toContain("<img");
  });
});
