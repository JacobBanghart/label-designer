/**
 * Who hosts this copy of the app, for the "Hosting sponsored by" line.
 *
 * The line must only appear where the sponsor really serves the app: not on
 * the Cloudflare deploy, and not on anyone's self-hosted copy. The host says
 * so itself: a sponsored container writes a same-origin `/hosting.json`
 * containing `{"sponsor":"ferrix"}` at startup. Everywhere else it says no
 * sponsor: the build's own public/hosting.json (`{"sponsor": null}`, served
 * as is by Cloudflare), or a 404 (the container, whose nginx serves this path
 * only from what the start-up script wrote). Anything but a JSON object
 * naming a known sponsor means "no sponsor".
 *
 * The answer is fetched once per page load and remembered in localStorage, so
 * an offline visit still shows what the last online one learned. Only a real
 * answer replaces the remembered one: going offline, or a server error, keeps
 * it. The service worker never caches the file (src/serviceWorker/sw.js), so a
 * host that stops sponsoring is believed on the next online visit.
 */

export type HostingSponsor = "ferrix";

export const HOSTING_URL = "/hosting.json";
export const HOSTING_KEY = "label-designer:hosting-sponsor";

const SPONSORS: readonly HostingSponsor[] = ["ferrix"];

/** The sponsor a /hosting.json body names, or null for anything else. */
export function parseHosting(body: string): HostingSponsor | null {
  let value: unknown;
  try {
    value = JSON.parse(body);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const sponsor = (value as { sponsor?: unknown }).sponsor;
  return SPONSORS.find((known) => known === sponsor) ?? null;
}

/** What the last real answer said, or null when there was none. */
export function readStoredHosting(
  storage: Pick<Storage, "getItem"> | null = globalThis.localStorage ?? null,
): HostingSponsor | null {
  try {
    const raw = storage?.getItem(HOSTING_KEY) ?? null;
    return SPONSORS.find((known) => known === raw) ?? null;
  } catch {
    return null;
  }
}

function storeHosting(storage: Pick<Storage, "setItem"> | null, sponsor: HostingSponsor | null) {
  try {
    storage?.setItem(HOSTING_KEY, sponsor ?? "none");
  } catch {
    // Not remembering only matters offline, where the line is then left out.
  }
}

export interface HostingDeps {
  fetch: (url: string, init: RequestInit) => Promise<Pick<Response, "ok" | "status" | "text">>;
  storage: Pick<Storage, "getItem" | "setItem"> | null;
}

/**
 * Ask the server who hosts it. A 2xx is read; a 404 or 410 means no file, so
 * no sponsor. Either is a real answer and is remembered. Offline, a failed
 * read, or any other status (a host mid-restart) falls back to the last
 * remembered answer.
 */
export async function resolveHosting(deps: HostingDeps): Promise<HostingSponsor | null> {
  let sponsor: HostingSponsor | null;
  try {
    // no-store: neither the HTTP cache nor the service worker may answer.
    const response = await deps.fetch(HOSTING_URL, {
      cache: "no-store",
      credentials: "omit",
    });
    if (response.ok) sponsor = parseHosting(await response.text());
    else if (response.status === 404 || response.status === 410) sponsor = null;
    else return readStoredHosting(deps.storage);
  } catch {
    return readStoredHosting(deps.storage);
  }
  storeHosting(deps.storage, sponsor);
  return sponsor;
}

let pending: Promise<HostingSponsor | null> | null = null;

/** resolveHosting against the real network and storage, once per page load. */
export function loadHosting(): Promise<HostingSponsor | null> {
  pending ??= resolveHosting({
    fetch: (url, init) => fetch(url, init),
    storage: globalThis.localStorage ?? null,
  });
  return pending;
}
