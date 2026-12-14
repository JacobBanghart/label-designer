import { describe, expect, it, vi } from "vite-plus/test";

import worker, { handleIngest, POSTHOG_BATCH_URL, type Context } from "./index.ts";

const SITE = "https://nobslabels.com";

const EVENT = {
  event: "print_result",
  session: "0123456789abcdef",
  properties: {
    transport: "usb",
    vendor_id: 0x0a5f,
    product_id: 0x0164,
    language: "zpl",
    language_source: "suggested",
    dpi: 203,
    width_mm: 102,
    height_mm: 152,
    stock: "4x6",
    copies: "1",
    records: "1",
    result: "ok",
    app_version: "abc1234-m4x2k3la",
    browser: "chrome",
    os: "linux",
  },
};

function post(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request(`${SITE}/ingest`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: SITE,
      Cookie: "session=secret",
      "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) Chrome/131.0.0.0",
      "X-Forwarded-For": "203.0.113.9",
      "CF-Connecting-IP": "203.0.113.9",
      ...headers,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

function context(): Context & { pending: Promise<unknown>[] } {
  const pending: Promise<unknown>[] = [];
  return { pending, waitUntil: (promise) => void pending.push(promise) };
}

function fakeFetch() {
  return vi.fn((_url: string, _init: RequestInit) => Promise.resolve(new Response(null)));
}

describe("handleIngest", () => {
  it("forwards an allowed event to PostHog with the key, and nothing of the visitor's", async () => {
    const fetch = fakeFetch();
    const ctx = context();
    const response = await handleIngest(post(EVENT), { POSTHOG_KEY: "phc_test" }, ctx, fetch);
    expect(response.status).toBe(204);
    await Promise.all(ctx.pending);

    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe(POSTHOG_BATCH_URL);
    expect(init.method).toBe("POST");
    // Only a content type: no cookie, user agent, or address.
    expect(init.headers).toEqual({ "Content-Type": "application/json" });
    expect(JSON.parse(init.body as string)).toEqual({
      api_key: "phc_test",
      batch: [
        {
          event: "print_result",
          distinct_id: "0123456789abcdef",
          properties: {
            ...EVENT.properties,
            $process_person_profile: false,
            $geoip_disable: true,
          },
        },
      ],
    });
    expect(init.body as string).not.toMatch(/203\.0\.113|secret|Mozilla/);
  });

  it("answers 204 and sends nothing without a key (staging)", async () => {
    for (const env of [{}, { POSTHOG_KEY: "" }, { POSTHOG_KEY: "  " }]) {
      const fetch = fakeFetch();
      const ctx = context();
      const response = await handleIngest(post(EVENT), env, ctx, fetch);
      expect(response.status).toBe(204);
      expect(ctx.pending).toEqual([]);
      expect(fetch).not.toHaveBeenCalled();
    }
  });

  it("drops an event with a property off the allowlist", async () => {
    const fetch = fakeFetch();
    const ctx = context();
    const bad = { ...EVENT, properties: { ...EVENT.properties, label_text: "Ada Lovelace" } };
    const response = await handleIngest(post(bad), { POSTHOG_KEY: "phc_test" }, ctx, fetch);
    expect(response.status).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("refuses anything but a small JSON POST from the site itself", async () => {
    const env = { POSTHOG_KEY: "phc_test" };
    const cases: [Request, number][] = [
      [new Request(`${SITE}/ingest`), 405],
      [post(EVENT, { "Content-Type": "text/plain" }), 415],
      [post(EVENT, { Origin: "https://evil.example" }), 403],
      [post("{not json"), 400],
      [post("[]"), 400],
      [post({ ...EVENT, pad: "x".repeat(4096) }), 413],
    ];
    for (const [request, status] of cases) {
      const fetch = fakeFetch();
      const response = await handleIngest(request, env, context(), fetch);
      expect(response.status, `${request.method} ${status}`).toBe(status);
      expect(fetch).not.toHaveBeenCalled();
    }
  });

  it("answers at once even if PostHog fails", async () => {
    const ctx = context();
    const fetch = vi.fn(() => Promise.reject(new Error("down")));
    const response = await handleIngest(post(EVENT), { POSTHOG_KEY: "phc_test" }, ctx, fetch);
    expect(response.status).toBe(204);
    await expect(Promise.all(ctx.pending)).resolves.toBeDefined();
  });
});

describe("the Worker", () => {
  it("hands every other path to the static assets, 404 page and all", async () => {
    const assets = vi.fn((request: Request) =>
      Promise.resolve(new Response(`asset ${new URL(request.url).pathname}`, { status: 404 })),
    );
    const env = { ASSETS: { fetch: assets } };
    for (const path of ["/", "/app", "/ingest/", "/ingestx", "/no-such-page"]) {
      const response = await worker.fetch(new Request(`${SITE}${path}`), env, context());
      expect(await response.text()).toBe(`asset ${path}`);
    }
    expect(assets).toHaveBeenCalledTimes(5);
  });

  it("answers /ingest itself", async () => {
    const assets = vi.fn();
    const response = await worker.fetch(post(EVENT), { ASSETS: { fetch: assets } }, context());
    expect(response.status).toBe(204);
    expect(assets).not.toHaveBeenCalled();
  });
});
