/**
 * /ingest on Cloudflare: forwards the anonymous printer stats
 * (src/site/telemetry.ts) to PostHog without the visitor's IP. The Worker's
 * entry, index.ts, sends only that path here.
 *
 * It accepts one small JSON event, checks it again against the
 * same allowlist the browser uses (src/site/telemetryEvents.ts), and drops it
 * if anything is off. An allowed event is sent on with the project key and
 * with person profiles and GeoIP turned off. Only the event goes: none of the
 * visitor's headers, cookies or address. With no POSTHOG_KEY (the staging
 * Worker) it answers 204 and sends nothing.
 *
 * POSTHOG_HOST picks the PostHog instance (an EU or self-hosted one); unset,
 * it is PostHog's US cloud. A self-hoster on Cloudflare sets both on their
 * own Worker (docs/self-hosting.md); the key is never in the repo.
 */

import { checkIngestBody, MAX_BODY_BYTES, type IngestBody } from "../site/telemetryEvents.ts";

export interface Env {
  /** PostHog's project API key, a Worker secret on the production Worker only. */
  POSTHOG_KEY?: string;
  /** PostHog's address, e.g. https://eu.i.posthog.com. Defaults to the US cloud. */
  POSTHOG_HOST?: string;
  /** The static assets (wrangler.jsonc assets.binding). */
  ASSETS: { fetch: (request: Request) => Promise<Response> };
}

/** The part of Cloudflare's ExecutionContext used here. */
export interface Context {
  waitUntil: (promise: Promise<unknown>) => void;
}

export const INGEST_PATH = "/ingest";
export const DEFAULT_POSTHOG_HOST = "https://us.i.posthog.com";

/** PostHog's batch endpoint at `host`, or null for anything but an http(s) origin. */
export function batchUrl(host: string | undefined): string | null {
  const raw = host?.trim() || DEFAULT_POSTHOG_HOST;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.pathname !== "/" || url.search !== "" || url.username !== "") return null;
  return `${url.origin}/batch/`;
}

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

const empty = (status: number) => new Response(null, { status });

/** PostHog's batch request for one checked event. */
export function posthogBatch(key: string, body: IngestBody): string {
  return JSON.stringify({
    api_key: key,
    batch: [
      {
        event: body.event,
        // The page load's random id: a session, not a person.
        distinct_id: body.session,
        properties: {
          ...body.properties,
          $process_person_profile: false,
          $geoip_disable: true,
        },
      },
    ],
  });
}

/** Reads the body as text, or null if it is longer than MAX_BODY_BYTES. */
async function readCapped(request: Request): Promise<string | null> {
  const declared = Number(request.headers.get("Content-Length") ?? "0");
  if (declared > MAX_BODY_BYTES) return null;
  const text = await request.text();
  return new TextEncoder().encode(text).length > MAX_BODY_BYTES ? null : text;
}

export async function handleIngest(
  request: Request,
  env: Pick<Env, "POSTHOG_KEY" | "POSTHOG_HOST">,
  ctx: Context,
  fetchImpl: Fetch = fetch,
): Promise<Response> {
  if (request.method !== "POST") {
    return new Response(null, { status: 405, headers: { Allow: "POST" } });
  }
  // Only the site's own pages: a browser always sends Origin on a POST.
  const origin = request.headers.get("Origin");
  if (origin !== null && origin !== new URL(request.url).origin) return empty(403);
  const type = request.headers.get("Content-Type") ?? "";
  if (!/^application\/json\b/i.test(type)) return empty(415);

  const text = await readCapped(request);
  if (text === null) return empty(413);
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return empty(400);
  }
  const body = checkIngestBody(parsed);
  if (!body) return empty(400);

  const key = env.POSTHOG_KEY?.trim() ?? "";
  const target = batchUrl(env.POSTHOG_HOST);
  if (key === "" || target === null) return empty(204);

  // Answer at once; the forward finishes in the background. A new request
  // with only a content type: nothing of the visitor's goes along.
  ctx.waitUntil(
    fetchImpl(target, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: posthogBatch(key, body),
    }).catch(() => {}),
  );
  return empty(204);
}
