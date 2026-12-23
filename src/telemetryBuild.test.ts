/**
 * Only the official site's build sends printer stats. Every other build
 * (staging, local, the Docker image) leaves SITE_TELEMETRY unset.
 */

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vite-plus/test";

import {
  cloudConfig,
  surveyConfig,
  telemetryFlag,
  withCloudCsp,
  withSurveyCsp,
} from "./site/buildFlags.ts";
import { TELEMETRY_BUILD } from "./site/telemetry.ts";

/** A config file without its comment lines: what it actually sets. */
function settings(file: string): string {
  return readFileSync(file, "utf8").replace(/^\s*(#|\/\/).*$/gm, "");
}

/** publish.yml's steps: each one's name and its text, comments left out. */
function workflowSteps(): { name: string; text: string }[] {
  const yml = settings(".github/workflows/publish.yml");
  return yml
    .split(/\n(?=\s*- (?:name|uses|run|id):)/)
    .map((text) => ({ name: /- name:\s*(.+)/.exec(text)?.[1]?.trim() ?? "", text }));
}

describe("SITE_SURVEY", () => {
  const id = "01234567-89ab-cdef-0123-456789abcdef";

  it("is a project key and a survey id, or off", () => {
    expect(surveyConfig(undefined)).toBeNull();
    expect(surveyConfig(" ")).toBeNull();
    expect(surveyConfig(`phc_abc123/${id}`)).toEqual({ key: "phc_abc123", id });
    // A personal key (phx_) is a secret and must never reach the page.
    for (const bad of [id, `phx_abc123/${id}`, "phc_abc123", `phc_abc123/${id}/x`]) {
      expect(() => surveyConfig(bad), bad).toThrow(/SITE_SURVEY/);
    }
  });

  it("opens the content security policy to PostHog, and to nothing else", () => {
    const headers = readFileSync("public/_headers", "utf8");
    expect(headers).not.toContain("posthog");
    const policy = /Content-Security-Policy: (.*)/.exec(withSurveyCsp(headers))![1]!;
    expect(policy).toContain("script-src 'self' https://us-assets.i.posthog.com;");
    expect(policy).toContain(
      "connect-src 'self' https://us-assets.i.posthog.com https://us.i.posthog.com;",
    );
    expect(policy.match(/https:/g)).toHaveLength(3);
    expect(() => withSurveyCsp("/*\n  X-Frame-Options: DENY\n")).toThrow();
  });
});

describe("SITE_GOOGLE_CLIENT_ID and SITE_DROPBOX_APP_KEY", () => {
  const google = "1234567890-abc123def.apps.googleusercontent.com";
  const dropbox = "abc123def456ghi";
  const headers = readFileSync("public/_headers", "utf8");
  const policy = (text: string) => /Content-Security-Policy: (.*)/.exec(text)![1]!;

  it("are public ids, each off on its own, and never a secret", () => {
    expect(cloudConfig(undefined, " ")).toEqual({ google: null, dropbox: null });
    expect(cloudConfig(google, undefined)).toEqual({ google, dropbox: null });
    expect(cloudConfig(undefined, dropbox)).toEqual({ google: null, dropbox });
    expect(() => cloudConfig("GOCSPX-abcdefghijklmnop", undefined)).toThrow(/GOOGLE/);
    expect(() => cloudConfig(undefined, "sl.u.token")).toThrow(/DROPBOX/);
    // This test run is a build without them.
    expect(__CLOUD__).toEqual({ google: null, dropbox: null });
  });

  it("open the policy to those services' APIs only, and to no script", () => {
    expect(withCloudCsp(headers, { google: null, dropbox: null })).toBe(headers);
    const both = policy(withCloudCsp(headers, { google, dropbox }));
    expect(both).toContain("script-src 'self';");
    expect(both).toContain(
      "connect-src 'self' https://www.googleapis.com https://api.dropboxapi.com https://content.dropboxapi.com;",
    );
    expect(policy(withCloudCsp(headers, { google: null, dropbox }))).not.toContain("google");
    // Together with the survey, as the real site has it.
    const all = policy(withSurveyCsp(withCloudCsp(headers, { google, dropbox })));
    expect(all).toContain("https://us.i.posthog.com https://www.googleapis.com");
  });
});

describe("SITE_TELEMETRY", () => {
  it("is off unless set to 1", () => {
    expect(telemetryFlag(undefined)).toBe(false);
    expect(telemetryFlag("")).toBe(false);
    expect(telemetryFlag(" 0 ")).toBe(false);
    expect(telemetryFlag("1")).toBe(true);
    expect(() => telemetryFlag("yes")).toThrow(/SITE_TELEMETRY/);
    // This test run is a build without it.
    expect(TELEMETRY_BUILD).toBe(false);
  });

  it("is set by the real site's build step in CI, and nowhere else", () => {
    const steps = workflowSteps().filter(({ text }) => text.includes("SITE_TELEMETRY"));
    expect(steps.map(({ name }) => name)).toEqual(["Build the real site"]);
    const real = steps[0]!;
    expect(real.text).toMatch(/SITE_TELEMETRY:\s*"1"/);
    expect(real.text).toContain("SITE_ORIGIN: https://nobslabels.com");
    const survey = /SITE_SURVEY:\s*(\S+)/.exec(real.text)?.[1];
    expect(surveyConfig(survey)).not.toBeNull();
    // The survey, which loads PostHog's script, is on that one build too.
    expect(workflowSteps().filter(({ text }) => text.includes("SITE_SURVEY"))).toHaveLength(1);
    const staging = workflowSteps().find(({ name }) => name === "Build staging")!;
    expect(staging.text).not.toContain("SITE_TELEMETRY");
  });

  it("is off in the Docker image and every self-hosting setup", () => {
    const dockerfile = settings("Dockerfile");
    expect(dockerfile).toMatch(/^ARG SITE_TELEMETRY=""$/m);
    expect(dockerfile).not.toMatch(/SITE_TELEMETRY=1|POSTHOG_KEY/);
    const deployFiles = readdirSync("deploy", { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name));
    for (const file of [...deployFiles, "wrangler.jsonc"]) {
      const text = settings(file);
      expect(text, file).not.toMatch(/SITE_TELEMETRY\s*[:=]\s*"?1/);
      // No PostHog key anywhere: an operator brings their own.
      expect(text, file).not.toMatch(/phc_[A-Za-z0-9]{8,}/);
    }
  });
});
