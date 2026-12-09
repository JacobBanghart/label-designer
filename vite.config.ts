/// <reference types="node" />

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { defineConfig, type Plugin } from "vite-plus";
import react from "@vitejs/plugin-react";

/**
 * A new id for every build: the commit when CI builds, plus the time, so two
 * builds of one commit still differ. The app and its service worker both carry
 * it, which is how an open tab tells "a newer version is waiting" from "the
 * worker has caught up with me" (src/ui/appUpdate.ts).
 */
const BUILD_ID = [process.env.GITHUB_SHA?.slice(0, 7) ?? "local", Date.now().toString(36)].join(
  "-",
);

/** Every file under `dir`, as paths relative to it with forward slashes. */
function listFiles(dir: string): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)).split(sep).join("/"));
}

/**
 * Writes dist/sw.js from src/serviceWorker/sw.js once the build is on disk,
 * with this build's id and the list of files to keep for offline use: every
 * file of the build except the host's headers file and the worker itself.
 *
 * Pages are listed by the path they are visited at, not their file name:
 * index.html is "/", app.html is "/app" and 404.html is "/404". Cloudflare
 * serves app.html only at /app (it redirects /app.html there), and a
 * redirected copy cannot answer a navigation.
 */
/** Files for the host or for crawlers, never fetched by the app itself. */
const HOST_ONLY = new Set([
  "_headers",
  "_redirects",
  "sw.js",
  "sitemap.xml",
  "og.png",
  // Always fetched from the network (src/site/hosting.ts).
  "hosting.json",
]);

function serviceWorkerPlugin(): Plugin {
  let outDir = "dist";
  return {
    name: "label-designer:service-worker",
    apply: "build",
    configResolved(config) {
      outDir = config.build.outDir;
    },
    closeBundle() {
      const precache = listFiles(outDir)
        .filter((file) => !HOST_ONLY.has(file) && !file.endsWith(".txt"))
        .map((file) => (file === "index.html" ? "/" : `/${file.replace(/^([^/]+)\.html$/, "$1")}`))
        .sort();
      const template = readFileSync("src/serviceWorker/sw.js", "utf8");
      const worker = template
        .replace('"__BUILD_ID__"', JSON.stringify(BUILD_ID))
        .replace('"__PRECACHE__"', JSON.stringify(JSON.stringify(precache)));
      writeFileSync(join(outDir, "sw.js"), worker);
    },
  };
}

/**
 * The public address of this copy, for the things that must be absolute: the
 * landing page's canonical link and share-preview URLs, and the sitemap. Set
 * SITE_ORIGIN (e.g. https://labels.example.com) when building for a known
 * host; left unset (the Docker image, which anyone can serve anywhere) those
 * are left out, and robots.txt lists no sitemap.
 */
function siteOrigin(): string {
  const raw = process.env.SITE_ORIGIN?.trim() ?? "";
  if (raw === "") return "";
  const url = new URL(raw);
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error(`SITE_ORIGIN must be an http(s) origin, got ${raw}`);
  }
  return url.origin;
}

/**
 * SITE_NOINDEX=1 keeps a copy out of search results: every page gets a robots
 * noindex tag and robots.txt lists no sitemap. The staging site sets it so it
 * never competes with the real one. Crawling stays allowed on purpose: a
 * crawler has to fetch a page to see its noindex tag.
 */
function siteNoindex(): boolean {
  const raw = process.env.SITE_NOINDEX?.trim() ?? "";
  if (raw === "" || raw === "0") return false;
  if (raw === "1") return true;
  throw new Error(`SITE_NOINDEX must be 1 or 0, got ${raw}`);
}

/** Search-engine extras for the landing page: see siteOrigin() and siteNoindex(). */
function seoPlugin(): Plugin {
  const origin = siteOrigin();
  const noindex = siteNoindex();
  return {
    name: "label-designer:seo",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(html, ctx) {
        if (noindex && !/<meta name="robots"/.test(html)) {
          html = html.replace("</head>", '  <meta name="robots" content="noindex" />\n  </head>');
        }
        if (ctx.path !== "/index.html" || origin === "") return html;
        return {
          html: html.replace(
            'property="og:image" content="/',
            `property="og:image" content="${origin}/`,
          ),
          tags: [
            { tag: "link", attrs: { rel: "canonical", href: `${origin}/` }, injectTo: "head" },
            { tag: "meta", attrs: { property: "og:url", content: `${origin}/` }, injectTo: "head" },
          ],
        };
      },
    },
    generateBundle() {
      const sitemapLine = origin === "" || noindex ? "" : `\nSitemap: ${origin}/sitemap.xml`;
      this.emitFile({
        type: "asset",
        fileName: "robots.txt",
        source: `User-agent: *\nAllow: /${sitemapLine}\n`,
      });
      if (origin === "" || noindex) return;
      this.emitFile({
        type: "asset",
        fileName: "sitemap.xml",
        source: [
          '<?xml version="1.0" encoding="UTF-8"?>',
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
          `  <url><loc>${origin}/</loc></url>`,
          `  <url><loc>${origin}/app</loc></url>`,
          "</urlset>",
          "",
        ].join("\n"),
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), serviceWorkerPlugin(), seoPlugin()],
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
  build: {
    // Three pages: the landing page at / (plain HTML, a little JS), the
    // editor at /app, and the not-found page the hosts serve for unknown paths.
    rolldownOptions: { input: { main: "index.html", app: "app.html", notFound: "404.html" } },
  },
  // Spreadsheet test fixtures, loaded with ?inline (src/editor/spreadsheet).
  assetsInclude: ["**/*.xlsx", "**/*.ods"],
  test: {
    environment: "node",
    // Agent worktrees live under .claude/ and contain partial checkouts, whose
    // unimplemented contract tests would otherwise fail the trunk's test run.
    exclude: ["**/node_modules/**", "**/dist/**", "**/.claude/**"],
  },
  staged: {
    // `vp check` alone let a commit land with failing contract tests, because
    // it only covers format/lint/types. The suite runs in under a second, so
    // there is no reason not to gate on it too.
    // The `sh -c '...' --` wrapper swallows the staged filenames lint-staged
    // appends; without it `vp test` treats them as a filter and reports "no
    // test files found" for a commit that touches no test.
    "*": ["vp check --fix", "sh -c 'vp test --run' --"],
  },
  fmt: {},
  lint: {
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
    rules: { "vite-plus/prefer-vite-plus-imports": "error" },
    options: { typeAware: true, typeCheck: true },
  },
});
