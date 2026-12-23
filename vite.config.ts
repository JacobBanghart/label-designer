/// <reference types="node" />

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { defineConfig, type Plugin } from "vite-plus";
import react from "@vitejs/plugin-react";

import { landingPath, LOCALES } from "./src/i18n/locales.ts";
import {
  cloudConfig,
  surveyConfig,
  telemetryFlag,
  withCloudCsp,
  withSurveyCsp,
} from "./src/site/buildFlags.ts";
import { landingVariant, type LandingMessages } from "./src/landing/localize.ts";
import {
  liveLink,
  robotsTxt,
  sitemapXml,
  withCloudCopy,
  withNoindex,
  withSurveyCopy,
  withTelemetryCopy,
  withTestCopyNote,
} from "./src/landing/seo.ts";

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
 * index.html is "/", app.html is "/app", 404.html is "/404" and a translated
 * landing page de/index.html is "/de/". Cloudflare serves app.html only at
 * /app (it redirects /app.html there), and a redirected copy cannot answer a
 * navigation.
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

/**
 * Source maps: built only for crash reports (SITE_TELEMETRY, see build below),
 * uploaded to PostHog by CI and deleted before deploy. Never served, so never
 * kept for offline use either: a precached file that is gone would stop the
 * service worker installing.
 */
function isSourceMap(file: string): boolean {
  return file.endsWith(".map");
}

/**
 * Text and schemas for people and agents to read (llms.txt, the font licences,
 * schema/label-document.v1.json; see docs/agents.md). The app never fetches
 * them, so they are not kept for offline use either.
 */
function forReadersOnly(file: string): boolean {
  return file.endsWith(".txt") || file.startsWith("schema/");
}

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
        .filter((file) => !HOST_ONLY.has(file) && !forReadersOnly(file) && !isSourceMap(file))
        .map((file) => {
          if (file === "index.html") return "/";
          if (file.endsWith("/index.html")) return `/${file.slice(0, -"index.html".length)}`;
          return `/${file.replace(/^([^/]+)\.html$/, "$1")}`;
        })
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
 * SITE_NOINDEX=1 keeps a copy out of search results: every page, each
 * translated landing page included, gets a robots noindex tag and there is
 * no sitemap (src/landing/seo.ts). The staging site sets it so it never
 * competes with the real one.
 */
function siteNoindex(): boolean {
  const raw = process.env.SITE_NOINDEX?.trim() ?? "";
  if (raw === "" || raw === "0") return false;
  if (raw === "1") return true;
  throw new Error(`SITE_NOINDEX must be 1 or 0, got ${raw}`);
}

/**
 * SITE_LIVE_ORIGIN (e.g. https://labels.example.com) marks this build as a
 * test copy of the site at that origin: the landing page and the editor say
 * so and link there (src/landing/seo.ts, src/site/testCopy.ts). The staging
 * site sets it, along with SITE_NOINDEX.
 */
function siteLiveOrigin(): string {
  const raw = process.env.SITE_LIVE_ORIGIN?.trim() ?? "";
  if (raw === "") return "";
  const url = new URL(raw);
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error(`SITE_LIVE_ORIGIN must be an http(s) origin, got ${raw}`);
  }
  return url.origin;
}

/** A translated landing page's messages (src/landing/locales/<locale>.json). */
function landingCatalog(locale: string): LandingMessages {
  return JSON.parse(readFileSync(`src/landing/locales/${locale}.json`, "utf8")) as LandingMessages;
}

/**
 * The landing page in every language, and search-engine extras (see
 * siteOrigin() and siteNoindex()). index.html is the English source; each
 * other language is written to <locale>/index.html (/de/, /pt-br/, ...) by
 * src/landing/localize.ts, which also cross-links them all (hreflang, the
 * footer's language list). The sitemap lists every variant.
 *
 * Runs after Vite's own HTML plugin (enforce: "post"), so the page it
 * translates already points at the built assets.
 */
function seoPlugin(): Plugin {
  const origin = siteOrigin();
  const noindex = siteNoindex();
  const live = siteLiveOrigin();
  // index.html as built, before the English variant drops the build markers.
  let source = "";
  return {
    name: "label-designer:seo",
    apply: "build",
    enforce: "post",
    transformIndexHtml: {
      order: "post",
      handler(html, ctx) {
        if (noindex) html = withNoindex(html);
        if (ctx.path !== "/index.html") return html;
        if (origin !== "") {
          html = html.replace(
            'property="og:image" content="/',
            `property="og:image" content="${origin}/`,
          );
        }
        html = withTestCopyNote(html, live);
        source = html;
        return liveLink(landingVariant(html, "en", {}, origin), landingPath("en"));
      },
    },
    generateBundle() {
      if (source === "") throw new Error("index.html was not built before the translations");
      // Asset URLs in the page's own tags (the font preload) are still Vite's
      // placeholders at this point; its HTML plugin fills them in only for
      // the pages it emits itself.
      source = source.replace(
        /__VITE_ASSET__([\w$]+)__(?:\$_(.*?)__)?/g,
        (_, id: string, postfix?: string) => `/${this.getFileName(id)}${postfix ?? ""}`,
      );
      for (const locale of LOCALES) {
        if (locale === "en") continue;
        this.emitFile({
          type: "asset",
          fileName: `${landingPath(locale).slice(1)}index.html`,
          source: liveLink(
            landingVariant(source, locale, landingCatalog(locale), origin),
            landingPath(locale),
          ),
        });
      }

      this.emitFile({ type: "asset", fileName: "robots.txt", source: robotsTxt(origin, noindex) });
      const sitemap = sitemapXml(origin, noindex);
      if (sitemap !== null)
        this.emitFile({ type: "asset", fileName: "sitemap.xml", source: sitemap });
    },
  };
}

/** SITE_TELEMETRY: whether this build sends the anonymous stats (src/site/buildFlags.ts). */
const TELEMETRY = telemetryFlag(process.env.SITE_TELEMETRY);

/**
 * Keeps the landing page's stats and feedback-form copy that fits this build
 * (withTelemetryCopy, withSurveyCopy), in the dev server too. Runs before the SEO plugin, so
 * every translation is made from the page as this build shows it.
 */
function telemetryCopyPlugin(): Plugin {
  return {
    name: "label-designer:telemetry-copy",
    transformIndexHtml: {
      order: "pre",
      handler: (html) =>
        withCloudCopy(
          withSurveyCopy(withTelemetryCopy(html, TELEMETRY), SURVEY !== null),
          CLOUD.google !== null || CLOUD.dropbox !== null,
        ),
    },
  };
}

/** SITE_SURVEY: the PostHog survey behind the Feedback button (src/site/buildFlags.ts). */
const SURVEY = surveyConfig(process.env.SITE_SURVEY);
if (SURVEY && !TELEMETRY) throw new Error("SITE_SURVEY needs SITE_TELEMETRY=1: the page says so");

/** SITE_GOOGLE_CLIENT_ID and SITE_DROPBOX_APP_KEY: sync with the person's own cloud storage. */
const CLOUD = cloudConfig(process.env.SITE_GOOGLE_CLIENT_ID, process.env.SITE_DROPBOX_APP_KEY);

/**
 * Lets a build with a survey load PostHog's script, and one with cloud sync
 * call those services; every other build keeps 'self' only.
 */
function cspPlugin(): Plugin {
  let outDir = "dist";
  return {
    name: "label-designer:csp",
    apply: "build",
    configResolved(config) {
      outDir = config.build.outDir;
    },
    closeBundle() {
      const file = join(outDir, "_headers");
      const headers = withCloudCsp(readFileSync(file, "utf8"), CLOUD);
      writeFileSync(file, SURVEY ? withSurveyCsp(headers) : headers);
    },
  };
}

export default defineConfig({
  plugins: [react(), serviceWorkerPlugin(), cspPlugin(), telemetryCopyPlugin(), seoPlugin()],
  define: {
    __BUILD_ID__: JSON.stringify(BUILD_ID),
    __LIVE_ORIGIN__: JSON.stringify(siteLiveOrigin()),
    __TELEMETRY__: JSON.stringify(TELEMETRY),
    __SURVEY__: JSON.stringify(SURVEY),
    __CLOUD__: JSON.stringify(CLOUD),
  },
  build: {
    // Crash reports (docs/telemetry.md) are read against the source: a build
    // that sends them writes source maps beside the bundle, with no
    // sourceMappingURL comment in it ("hidden"). CI uploads them to PostHog
    // and deletes them before deploying; the Dockerfile deletes them too.
    sourcemap: TELEMETRY ? "hidden" : false,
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
