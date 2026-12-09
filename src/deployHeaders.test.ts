/**
 * The hosted copy (Cloudflare, public/_headers) and the container
 * (deploy/nginx.conf) serve the same build and must send the same headers.
 * Two files kept "in step" by a comment drift; this keeps them in step.
 */

import { describe, expect, it } from "vite-plus/test";

import cloudflare from "../public/_headers?raw";
import nginx from "../deploy/nginx.conf?raw";
import security from "../deploy/security-headers.conf?raw";
import redirectsFile from "../public/_redirects?raw";
import { landingPath, LOCALES } from "./i18n/locales.ts";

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
    ["/", "= /"],
    ["/index.html", "= /index.html"],
    ["/app", "= /app"],
    ["/404", "= /404"],
    ["/sw.js", "= /sw.js"],
    ["/skip-to-app.js", "= /skip-to-app.js"],
  ])("caches %s the same way", (path, location) => {
    expect(blocks.get(location)?.headers.get("cache-control")).toBe(
      rules.get(path)?.get("cache-control"),
    );
  });

  it("redirects /why to / and /app.html to /app, as public/_redirects does", () => {
    const redirects = new Map(
      redirectsFile
        .split("\n")
        .filter((line) => line.trim() !== "" && !line.startsWith("#"))
        .map((line) => {
          const [from, to, status] = line.trim().split(/\s+/);
          return [from!, `${status} ${to}`];
        }),
    );
    for (const [from, to] of redirects) {
      expect(blocks.get(`= ${from}`)?.body, from).toMatch(
        new RegExp(`return ${to.replace("/", "\\/")};`),
      );
    }
    expect(blocks.get("= /app.html")?.body).toMatch(/return 301 \/app;/);
  });

  it("serves each translated landing page at /<locale>/, revalidated like /", () => {
    const paths = LOCALES.filter((locale) => locale !== "en").map(landingPath);
    const regex = [...blocks].filter(([where]) => where.startsWith("~"));
    const page = regex.find(([where]) => where.endsWith('/$"'));
    const redirect = regex.find(([where]) => where.endsWith('(/index\\.html)?$"'));
    expect(page, "a regex location for /<locale>/").toBeDefined();
    expect(redirect, "a regex location redirecting /<locale>").toBeDefined();
    const [where, block] = page!;
    for (const path of paths) {
      const segment = path.slice(1, -1);
      expect(where).toMatch(new RegExp(`[(|]${segment.replace("-", "\\-")}[|)]`));
      expect(rules.get(path)?.get("cache-control"), path).toBe(block.headers.get("cache-control"));
    }
    expect(block.headers.get("cache-control")).toBe(rules.get("/")?.get("cache-control"));
    expect(block.body).toMatch(/try_files \/\$1\/index\.html =404;/);
    expect(redirect![0]).toBe(where.replace('/$"', '(/index\\.html)?$"'));
    expect(redirect![1].body).toMatch(/return 301 \/\$1\/;/);
  });

  it("answers unknown paths with the 404 page, but not /hosting.json", () => {
    expect(blocks.get("/")?.body).toMatch(/error_page 404 \/404\.html;/);
    expect(blocks.get("/")?.body).toMatch(/try_files \$uri =404;/);
    expect(blocks.get("= /hosting.json")?.body).not.toMatch(/error_page/);
  });

  it("never caches /hosting.json, and never answers it with the app page", () => {
    const block = blocks.get("= /hosting.json");
    expect(block?.headers.get("cache-control")).toBe("no-store");
    expect(block?.body).toMatch(/try_files \/hosting\.json =404;/);
    expect(block?.body).toMatch(/default_type application\/json;/);
  });
});
