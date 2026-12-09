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
 * index.html is "/" and why.html is "/why". Cloudflare serves why.html only at
 * /why (it redirects /why.html there), and a redirected copy cannot answer a
 * navigation.
 */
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
        .filter((file) => file !== "_headers" && file !== "sw.js" && !file.endsWith(".txt"))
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

export default defineConfig({
  plugins: [react(), serviceWorkerPlugin()],
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
  build: {
    // Two pages: the editor, and the /why pitch page (plain HTML, a little JS).
    rolldownOptions: { input: { main: "index.html", why: "why.html" } },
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
