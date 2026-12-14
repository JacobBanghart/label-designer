/**
 * public/llms.txt and docs/agents.md tell agents how to make a label, so a
 * number or name in them that drifts from the code sends agents wrong. These
 * hold the facts they quote to the code.
 */

import { existsSync } from "node:fs";

import { describe, expect, it } from "vite-plus/test";

import llms from "../public/llms.txt?raw";
import agents from "../docs/agents.md?raw";
import { SYMBOLOGIES } from "./core/barcode/index.ts";
import { documentGeometry } from "./core/label.ts";
import { createDocument } from "./editor/operations.ts";
import { sitemapXml } from "./landing/seo.ts";
import {
  COMPRESSED_PREFIX,
  DATA_PARAM,
  LINK_PARAM,
  MAX_LINK_JSON_BYTES,
} from "./storage/labelLink.ts";

const docs = [
  ["public/llms.txt", llms],
  ["docs/agents.md", agents],
] as const;

describe("agent docs", () => {
  it("follow the llms.txt layout: a title, then a one-paragraph summary", () => {
    const [title, blank, summary] = llms.split("\n");
    expect(title).toBe("# No BS Labels");
    expect(blank).toBe("");
    expect(summary).toMatch(/^> \S/);
  });

  it.each(docs)("%s gives the link format and cap the code uses", (_, text) => {
    expect(text).toContain(`/app#${LINK_PARAM}=`);
    expect(text).toContain(`&${DATA_PARAM}=`);
    expect(text).toContain(`\`${COMPRESSED_PREFIX}\``);
    expect(text).toContain(`${MAX_LINK_JSON_BYTES / 1024} KB`);
  });

  it.each(docs)("%s names every barcode the app makes", (_, text) => {
    for (const symbology of SYMBOLOGIES) expect(text).toContain(symbology);
  });

  it.each(docs)("%s gives label sizes in dots as the app computes them", (_, text) => {
    for (const sizeId of ["4x6", "2x1"] as const) {
      const { widthPx, heightPx } = documentGeometry(createDocument(sizeId));
      expect(text).toContain(`${widthPx} x ${heightPx}`);
    }
  });

  it("links llms.txt only to pages and files the site has", () => {
    const local = [...llms.matchAll(/\]\((\/[^)]*)\)/g)].map((match) => match[1]!);
    expect(local).toContain("/schema/label-document.v1.json");
    for (const path of local) {
      const file = path === "/" ? "index.html" : path === "/app" ? "app.html" : `public${path}`;
      expect(existsSync(file), path).toBe(true);
    }
  });

  it("leaves llms.txt out of the sitemap", () => {
    expect(sitemapXml("https://labels.example.com", false)).not.toContain("llms");
  });
});
