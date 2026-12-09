/**
 * The hosted copy (Cloudflare, public/_headers) and the container
 * (deploy/nginx.conf) serve the same build and must send the same headers.
 * Two files kept "in step" by a comment drift; this keeps them in step.
 */

import { describe, expect, it } from "vite-plus/test";

import cloudflare from "../public/_headers?raw";
import nginx from "../deploy/nginx.conf?raw";
import security from "../deploy/security-headers.conf?raw";

/** public/_headers as path → header name (lowercase) → value. */
function parseHeadersFile(text: string): Map<string, Map<string, string>> {
  const rules = new Map<string, Map<string, string>>();
  let current: Map<string, string> | null = null;
  for (const line of text.split("\n")) {
    if (line.trim() === "" || line.trimStart().startsWith("#")) continue;
    if (!/^\s/.test(line)) {
      current = new Map();
      rules.set(line.trim(), current);
      continue;
    }
    const at = line.indexOf(":");
    current?.set(line.slice(0, at).trim().toLowerCase(), line.slice(at + 1).trim());
  }
  return rules;
}

/** `add_header Name "value" [always];` lines as name (lowercase) → value. */
function addHeaders(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const match of text.matchAll(/^\s*add_header\s+(\S+)\s+"([^"]*)"(?:\s+always)?;/gm)) {
    out.set(match[1]!.toLowerCase(), match[2]!);
  }
  return out;
}

/** Each `location ... { }` block's header settings, keyed by its match ("= /sw.js", "/assets/"). */
function locations(text: string): Map<string, { body: string; headers: Map<string, string> }> {
  const out = new Map<string, { body: string; headers: Map<string, string> }>();
  for (const match of text.matchAll(/^\s*location\s+([^{\n]+?)\s*\{([^}]*)\}/gm)) {
    out.set(match[1]!, { body: match[2]!, headers: addHeaders(match[2]!) });
  }
  return out;
}

const rules = parseHeadersFile(cloudflare);
const blocks = locations(nginx);

describe("container headers match the hosted copy's", () => {
  it("sends the same security headers", () => {
    expect(addHeaders(security)).toEqual(rules.get("/*"));
  });

  it("puts the security headers on every location", () => {
    expect(blocks.size).toBeGreaterThan(0);
    for (const [where, block] of blocks) {
      expect(block.body, where).toContain("include /etc/nginx/security-headers.conf;");
    }
  });

  it.each([
    ["/assets/*", "/assets/"],
    ["/index.html", "= /index.html"],
    ["/sw.js", "= /sw.js"],
  ])("caches %s the same way", (path, location) => {
    expect(blocks.get(location)?.headers.get("cache-control")).toBe(
      rules.get(path)?.get("cache-control"),
    );
  });

  it("never caches /hosting.json, and never answers it with the app page", () => {
    const block = blocks.get("= /hosting.json");
    expect(block?.headers.get("cache-control")).toBe("no-store");
    expect(block?.body).toMatch(/try_files \/hosting\.json =404;/);
    expect(block?.body).toMatch(/default_type application\/json;/);
  });
});
