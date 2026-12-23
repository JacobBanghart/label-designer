/**
 * Getting the person's permission to keep a file in their Google Drive or
 * Dropbox: the browser goes to the service's own page and comes back to /app
 * with the answer. No popup (phones block them) and no script of theirs.
 *
 * What comes back lasts a few hours and is kept in this tab's sessionStorage
 * only: nothing that opens someone's storage stays behind in the browser. The
 * next visit asks again, which for a service already allowed is a quick trip
 * there and back.
 */

import { type CloudService, type CloudServiceId } from "./services.ts";
import { StoreError, type StoreProblem } from "./store.ts";

const PENDING_KEY = "label-designer:cloud-signin";
const TOKEN_KEY = "label-designer:cloud-token";
/** Where every service sends the browser back. Registered with each of them. */
const RETURN_PATH = "/app";
/** Not used in its last minute, so it can't run out halfway through a sync. */
const MARGIN_MS = 60_000;

interface Pending {
  service: CloudServiceId;
  /** Sent there and expected back, so an answer to somebody else's question is refused. */
  state: string;
  /** PKCE's secret half; only its hash is sent with the question. */
  verifier: string;
  /** The editor's own query string (?lang=), put back afterwards. */
  search: string;
}

/** The answer a service sent the browser back with. */
export type SignInReturn =
  | { service: CloudServiceId; ok: true; code: string; verifier: string }
  | { service: CloudServiceId; ok: true; token: string; expiresIn: number }
  | { service: CloudServiceId; ok: false; problem: StoreProblem };

const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");

const random = () => base64url(crypto.getRandomValues(new Uint8Array(32)));

/** The address that asks. Split from startSignIn for the tests. */
export async function signInAddress(
  service: CloudService,
  { state, verifier }: Pick<Pending, "state" | "verifier">,
  origin: string,
): Promise<string> {
  const url = new URL(service.signInUrl);
  const { searchParams } = url;
  searchParams.set("client_id", service.clientId);
  searchParams.set("redirect_uri", `${origin}${RETURN_PATH}`);
  searchParams.set("scope", service.scope);
  searchParams.set("state", state);
  if (service.grant.kind === "code") {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
    searchParams.set("response_type", "code");
    searchParams.set("code_challenge", base64url(new Uint8Array(digest)));
    searchParams.set("code_challenge_method", "S256");
  } else {
    searchParams.set("response_type", "token");
  }
  return url.href;
}

/** Leaves for the service's page. Everything must be saved first. */
export async function startSignIn(service: CloudService): Promise<void> {
  const pending: Pending = {
    service: service.id,
    state: random(),
    verifier: random(),
    search: location.search,
  };
  const address = await signInAddress(service, pending, location.origin);
  sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending));
  location.assign(address);
}

/** Reads the answer out of the address the browser came back to; null if there is none. */
export function readReturn(
  pending: Pending,
  address: Pick<Location, "search" | "hash">,
): SignInReturn | null {
  const { service } = pending;
  const query = new URLSearchParams(address.search);
  const fragment = new URLSearchParams(address.hash.replace(/^#/, ""));
  const get = (name: string) => query.get(name) ?? fragment.get(name);
  const code = query.get("code");
  const token = fragment.get("access_token");
  const error = get("error");
  if (!code && !token && !error) return null;
  if (get("state") !== pending.state) return { service, ok: false, problem: "refused" };
  if (code) return { service, ok: true, code, verifier: pending.verifier };
  if (token) return { service, ok: true, token, expiresIn: Number(fragment.get("expires_in")) };
  return { service, ok: false, problem: error === "access_denied" ? "denied" : "refused" };
}

/**
 * Called before anything else reads the address: takes the answer and puts
 * the editor's own address back, so it is not in the history, a bookmark or
 * anything the page goes on to do.
 */
export function takeSignInReturn(): SignInReturn | null {
  try {
    const raw = sessionStorage.getItem(PENDING_KEY);
    if (raw === null) return null;
    sessionStorage.removeItem(PENDING_KEY);
    const pending = JSON.parse(raw) as Pending;
    const answer = readReturn(pending, location);
    if (answer) history.replaceState(history.state, "", `${location.pathname}${pending.search}`);
    return answer;
  } catch {
    return null;
  }
}

/** Turns the answer into access, and keeps it for this tab. */
export async function finishSignIn(service: CloudService, answer: SignInReturn): Promise<string> {
  if (!answer.ok) throw new StoreError(answer.problem);
  let token: string;
  let expiresIn: number;
  if ("token" in answer) ({ token, expiresIn } = answer);
  else {
    if (service.grant.kind !== "code") throw new StoreError("refused");
    let response: Response;
    try {
      response = await fetch(service.grant.tokenUrl, {
        method: "POST",
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code: answer.code,
          code_verifier: answer.verifier,
          client_id: service.clientId,
          redirect_uri: `${location.origin}${RETURN_PATH}`,
        }),
        referrerPolicy: "no-referrer",
      });
    } catch {
      throw new StoreError("network");
    }
    const body = (await response.json().catch(() => ({}))) as {
      access_token?: string;
      expires_in?: number;
    };
    if (!response.ok || !body.access_token) throw new StoreError("refused");
    token = body.access_token;
    expiresIn = Number(body.expires_in);
  }
  const expiresAt = Date.now() + (Number.isFinite(expiresIn) ? expiresIn : 3600) * 1000;
  try {
    sessionStorage.setItem(`${TOKEN_KEY}:${service.id}`, JSON.stringify({ token, expiresAt }));
  } catch {
    // Good for this one sync, then.
  }
  return token;
}

/** This tab's access to `id`, or null when it has none that will last. */
export function heldToken(id: CloudServiceId): string | null {
  try {
    const raw = sessionStorage.getItem(`${TOKEN_KEY}:${id}`);
    const held = raw ? (JSON.parse(raw) as { token: string; expiresAt: number }) : null;
    return held && held.expiresAt - MARGIN_MS > Date.now() ? held.token : null;
  } catch {
    return null;
  }
}

export function dropToken(id: CloudServiceId): void {
  try {
    sessionStorage.removeItem(`${TOKEN_KEY}:${id}`);
  } catch {
    /* nothing meaningful to do */
  }
}
