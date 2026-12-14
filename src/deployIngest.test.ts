/**
 * /ingest outside Cloudflare: the Docker image's nginx answers it with
 * deploy/ingest.js (njs) and deploy/docker-entrypoint.d/45-ingest.sh. Off
 * unless the operator sets their own POSTHOG_KEY; then it checks events
 * against the same allowlist as the Worker.
 */

import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vite-plus/test";

// @ts-expect-error -- plain JavaScript for njs, without types.
import ingestModule from "../deploy/ingest.js";
import { BAD_REPORTS, REPORT_BODY } from "./site/crashReportFixtures.ts";
import { allowlistJson, checkIngestBody, MAX_BODY_BYTES } from "./site/telemetryEvents.ts";
import { posthogBatch } from "./worker/ingest.ts";

interface Ingest {
  ALLOWLIST: unknown;
  check: (body: unknown) => unknown;
  batch: (key: string, body: unknown) => string;
  ingest: (r: FakeRequest) => void;
}
const njs = ingestModule as Ingest;

const EVENT = {
  event: "test_print",
  session: "0123456789abcdef",
  properties: { transport: "usb", vendor_id: 2655, language: "zpl", result: "ok", os: "linux" },
};

describe("deploy/ingest.js", () => {
  it("carries the allowlist exactly", () => {
    // On a mismatch, paste the expected value into ALLOWLIST in deploy/ingest.js.
    expect(njs.ALLOWLIST).toEqual(JSON.parse(JSON.stringify(allowlistJson())));
  });

  it("accepts and drops the same bodies as the Worker", () => {
    const cases = [
      EVENT,
      { ...EVENT, extra: 1 },
      { ...EVENT, event: "pageview" },
      { ...EVENT, event: "hasOwnProperty" },
      { ...EVENT, session: "x" },
      { ...EVENT, properties: { ...EVENT.properties, label: "Ada" } },
      { ...EVENT, properties: { ...EVENT.properties, vendor_id: 70000 } },
      { ...EVENT, properties: { ...EVENT.properties, vendor_id: 1.5 } },
      { ...EVENT, properties: { ...EVENT.properties, app_version: "Ada Lovelace" } },
      { ...EVENT, properties: { transport: "dialog", copies: "1" } },
      { ...EVENT, properties: { stock: "custom" } },
      { ...EVENT, properties: [] },
      null,
      [],
      REPORT_BODY,
      ...BAD_REPORTS.map(([, body]) => body),
    ];
    for (const body of cases) {
      expect(njs.check(body), JSON.stringify(body)).toEqual(checkIngestBody(body));
    }
  });

  it("drops every crash report the Worker drops, and passes a good one", () => {
    expect(njs.check(REPORT_BODY)).toEqual(REPORT_BODY);
    for (const [why, body] of BAD_REPORTS) expect(njs.check(body), why).toBeNull();
  });

  it("builds the same PostHog request as the Worker", () => {
    const checked = checkIngestBody(EVENT)!;
    expect(JSON.parse(njs.batch("phc_k", checked))).toEqual(
      JSON.parse(posthogBatch("phc_k", checked)),
    );
  });
});

interface FakeRequest {
  method: string;
  headersIn: Record<string, string | undefined>;
  headersOut: Record<string, string>;
  requestText: string;
  variables: Record<string, string>;
  status?: number;
  subrequests: { uri: string; options: { method: string; body: string; detached: boolean } }[];
  return: (status: number) => void;
  subrequest: (uri: string, options: { method: string; body: string; detached: boolean }) => void;
}

function request(options: Partial<FakeRequest> & { body?: unknown } = {}): FakeRequest {
  const r: FakeRequest = {
    method: "POST",
    headersIn: {
      Host: "labels.example.com",
      Origin: "https://labels.example.com",
      "Content-Type": "application/json",
    },
    headersOut: {},
    requestText: JSON.stringify(options.body ?? EVENT),
    variables: { posthog_key: "" },
    subrequests: [],
    return(status) {
      r.status = status;
    },
    subrequest(uri, opts) {
      r.subrequests.push({ uri, options: opts });
    },
    ...options,
  };
  return r;
}

describe("the njs handler", () => {
  it("answers 204 and forwards nothing without a key", () => {
    const r = request();
    njs.ingest(r);
    expect(r.status).toBe(204);
    expect(r.subrequests).toEqual([]);
  });

  it("forwards a checked event with the key, detached", () => {
    const r = request({ variables: { posthog_key: "phc_k" } });
    njs.ingest(r);
    expect(r.status).toBe(204);
    expect(r.subrequests).toHaveLength(1);
    const [{ uri, options }] = r.subrequests as [FakeRequest["subrequests"][0]];
    expect(uri).toBe("/_ingest_forward");
    expect(options.method).toBe("POST");
    expect(options.detached).toBe(true);
    expect(JSON.parse(options.body)).toEqual(
      JSON.parse(posthogBatch("phc_k", checkIngestBody(EVENT)!)),
    );
  });

  it("refuses what the Worker refuses", () => {
    const key = { posthog_key: "phc_k" };
    const cases: [FakeRequest, number][] = [
      [request({ method: "GET", variables: key }), 405],
      [
        request({
          variables: key,
          headersIn: {
            Host: "a.example",
            Origin: "https://b.example",
            "Content-Type": "application/json",
          },
        }),
        403,
      ],
      [
        request({
          variables: key,
          headersIn: {
            Host: "a.example",
            Origin: "https://a.example",
            "Content-Type": "text/plain",
          },
        }),
        415,
      ],
      [request({ variables: key, requestText: "{" }), 400],
      [request({ variables: key, body: { ...EVENT, extra: 1 } }), 400],
      [request({ variables: key, requestText: " ".repeat(MAX_BODY_BYTES + 1) }), 413],
    ];
    for (const [r, status] of cases) {
      njs.ingest(r);
      expect(r.status, String(status)).toBe(status);
      expect(r.subrequests).toEqual([]);
    }
  });

  it("allows the address a proxy passed on", () => {
    const r = request({
      headersIn: {
        Host: "127.0.0.1:8080",
        "X-Forwarded-Host": "labels.example.com",
        Origin: "https://labels.example.com",
        "Content-Type": "application/json",
      },
    });
    njs.ingest(r);
    expect(r.status).toBe(204);
  });
});

/** Runs the start-up script with `env`; returns the location it wrote. */
function startUp(env: Record<string, string>): { conf: string; stderr: string } {
  const dir = mkdtempSync(join(tmpdir(), "ingest-"));
  try {
    const run = spawnSync("sh", ["deploy/docker-entrypoint.d/45-ingest.sh"], {
      env: { PATH: process.env.PATH, INGEST_DIR: dir, INGEST_RESOLVERS: "192.0.2.53", ...env },
      encoding: "utf8",
    });
    expect(run.status, run.stderr).toBe(0);
    return { conf: readFileSync(join(dir, "ingest.conf"), "utf8"), stderr: run.stderr };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("45-ingest.sh", () => {
  it("writes a bare 204 without a key: nothing forwarded", () => {
    const { conf } = startUp({});
    expect(conf).toContain("location = /ingest");
    expect(conf).toContain("return 204;");
    expect(conf).not.toMatch(/proxy_pass|js_content|js_import|posthog/);
  });

  it("takes a body as big as the allowlist allows, in memory where njs can read it", () => {
    const { conf } = startUp({ POSTHOG_KEY: "phc_abc123" });
    const size = (name: string) => Number(new RegExp(`${name} (\\d+)k;`).exec(conf)?.[1]) * 1024;
    expect(size("client_max_body_size")).toBeGreaterThanOrEqual(MAX_BODY_BYTES);
    expect(size("client_body_buffer_size")).toBeGreaterThanOrEqual(MAX_BODY_BYTES);
  });

  it("forwards with the operator's key, to US cloud by default", () => {
    const { conf } = startUp({ POSTHOG_KEY: "phc_abc123" });
    expect(conf).toContain("js_import ingest from /etc/nginx/njs/ingest.js;");
    expect(conf).toContain('set $posthog_key "phc_abc123";');
    expect(conf).toContain("js_content ingest.ingest;");
    expect(conf).toContain('set $posthog_host "https://us.i.posthog.com";');
    expect(conf).toContain("proxy_pass $posthog_host/batch/;");
    expect(conf).toContain("proxy_pass_request_headers off;");
    expect(conf).toContain("proxy_ssl_verify on;");
    expect(conf).toContain("resolver 192.0.2.53 ");
    expect(conf).toMatch(/location = \/_ingest_forward \{\s*internal;/);
  });

  it("takes another PostHog host", () => {
    const { conf } = startUp({ POSTHOG_KEY: "phc_abc", POSTHOG_HOST: "https://eu.i.posthog.com/" });
    expect(conf).toContain('set $posthog_host "https://eu.i.posthog.com";');
  });

  it("refuses a key or host that could change nginx's config", () => {
    const cases: Record<string, string>[] = [
      { POSTHOG_KEY: 'phc"; return 200; #' },
      { POSTHOG_KEY: "phc abc" },
      { POSTHOG_KEY: "phc_abc", POSTHOG_HOST: "https://x/;evil" },
      { POSTHOG_KEY: "phc_abc", POSTHOG_HOST: "eu.i.posthog.com" },
      { POSTHOG_KEY: "phc_abc", POSTHOG_HOST: "https://x/path" },
    ];
    for (const env of cases) {
      const { conf, stderr } = startUp(env);
      expect(conf, JSON.stringify(env)).not.toMatch(/proxy_pass|js_content/);
      expect(stderr).toMatch(/not forwarding/);
    }
  });
});
