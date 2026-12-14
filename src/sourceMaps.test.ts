/**
 * Crash reports are read against source maps (docs/telemetry.md), which the
 * real site's build writes and CI uploads to PostHog. They must never be
 * served: not by the Worker, not by the Docker image, and not kept by the
 * service worker for offline use.
 */

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vite-plus/test";

/** A config file without its comment lines: what it actually does. */
function settings(file: string): string {
  return readFileSync(file, "utf8").replace(/^\s*(#|\/\/).*$/gm, "");
}

/** The deploy job's step names, in order. */
function deploySteps(): { name: string; text: string }[] {
  const yml = settings(".github/workflows/publish.yml");
  const deploy = yml.slice(yml.indexOf("\n  deploy:"), yml.indexOf("\n  publish:"));
  return deploy
    .split(/\n(?=\s*- (?:name|uses|run|id):)/)
    .map((text) => ({ name: /- name:\s*(.+)/.exec(text)?.[1]?.trim() ?? "", text }));
}

describe("source maps in CI", () => {
  it("are uploaded and removed between the real site's build and its deploy", () => {
    const names = deploySteps().map(({ name }) => name);
    const at = (name: string) => {
      const index = names.indexOf(name);
      expect(index, name).toBeGreaterThan(-1);
      return index;
    };
    expect(at("Build the real site")).toBeLessThan(at("Upload source maps to PostHog"));
    expect(at("Upload source maps to PostHog")).toBeLessThan(at("Remove source maps"));
    expect(at("Remove source maps")).toBeLessThan(at("Deploy the real site"));
  });

  it("are uploaded with a pinned posthog-cli, only when the key is set", () => {
    const step = deploySteps().find(({ name }) => name === "Upload source maps to PostHog")!;
    expect(step.text).toContain("POSTHOG_CLI_API_KEY: ${{ secrets.POSTHOG_SOURCEMAP_KEY }}");
    expect(step.text).toMatch(/if \[ -z "\$POSTHOG_CLI_API_KEY" \]; then[\s\S]*?exit 0\s*fi/);
    const runs = [...step.text.matchAll(/npx --yes (@posthog\/cli@\S+) sourcemap (\w+)/g)];
    expect(runs.map((m) => m[2])).toEqual(["inject", "upload"]);
    for (const m of runs) expect(m[1]).toMatch(/^@posthog\/cli@\d+\.\d+\.\d+$/);
  });

  it("are removed from the Docker image", () => {
    expect(settings("Dockerfile")).toMatch(
      /vp build[^\n]*\\\n\s*&& find dist -name '\*\.map' -delete/,
    );
  });

  it("are only built hidden, and posthog-cli is no dependency of the app", () => {
    expect(settings("vite.config.ts")).toContain('sourcemap: TELEMETRY ? "hidden" : false,');
    const pkg = readFileSync("package.json", "utf8");
    expect(pkg).not.toMatch(/posthog/i);
  });
});

/** Runs scripts/remove-sourcemaps.sh on a build laid out from `files`. */
function removeSourcemaps(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), "maps-"));
  try {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(join(dir, path, ".."), { recursive: true });
      writeFileSync(join(dir, path), text);
    }
    const run = spawnSync("sh", ["scripts/remove-sourcemaps.sh", dir], { encoding: "utf8" });
    const left = Object.keys(files).filter((path) => existsSync(join(dir, path)));
    return { status: run.status, stderr: run.stderr, left };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("scripts/remove-sourcemaps.sh", () => {
  const SW = `const PRECACHE = JSON.parse("[\\"/\\",\\"/assets/app-x.js\\"]");`;

  it("deletes every map and passes a clean build", () => {
    const { status, left } = removeSourcemaps({
      "assets/app-x.js": "let a=1;\n//# chunkId=0197e6db-9a73-7b91-9e80-4e1b7158db5c",
      "assets/app-x.js.map": "{}",
      "assets/deep/x.css.map": "{}",
      "sw.js": SW,
    });
    expect(status).toBe(0);
    expect(left.sort()).toEqual(["assets/app-x.js", "sw.js"]);
  });

  it("fails when the bundle points at a map", () => {
    for (const comment of [
      "//# sourceMappingURL=app-x.js.map",
      "/*# sourceMappingURL=x.css.map */",
    ]) {
      const { status, stderr } = removeSourcemaps({ "assets/app-x.js": `let a=1;\n${comment}` });
      expect(status, comment).toBe(1);
      expect(stderr).toMatch(/point at a source map/);
    }
  });

  it("fails when the service worker would precache a map", () => {
    const { status, stderr } = removeSourcemaps({
      "sw.js": `const PRECACHE = JSON.parse("[\\"/assets/app-x.js.map\\"]");`,
    });
    expect(status).toBe(1);
    expect(stderr).toMatch(/precaches a source map/);
  });
});
