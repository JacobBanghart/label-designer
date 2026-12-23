/**
 * Build settings read by vite.config.ts that the app's own code depends on,
 * kept here so they can be tested.
 */

/**
 * SITE_TELEMETRY=1 turns on the anonymous printer stats (telemetry.ts): the
 * first-visit notice, the switch in the Printer tab, the landing page's
 * description of them, and the events sent to /ingest. Off unless set: only
 * the official site's CI build sets it. Staging, local builds and the Docker
 * image leave it out, and then the sending code is compiled out of the
 * bundle. A self-hoster may set it, with their own PostHog key
 * (docs/self-hosting.md).
 */
export function telemetryFlag(raw: string | undefined): boolean {
  const value = raw?.trim() ?? "";
  if (value === "" || value === "0") return false;
  if (value === "1") return true;
  throw new Error(`SITE_TELEMETRY must be 1 or 0, got ${value}`);
}

/** The PostHog survey behind the Feedback button: a public project key and the survey's id. */
export interface SurveyConfig {
  key: string;
  id: string;
}

/**
 * SITE_SURVEY="<project key>/<survey id>" puts a PostHog survey behind the
 * Feedback button (feedback.ts), and lets the page load PostHog's script when
 * it is clicked. Neither value is a secret: both are in the page anyone gets.
 * Off unless set, and then Feedback opens a GitHub issue and no other site is
 * ever contacted.
 */
export function surveyConfig(raw: string | undefined): SurveyConfig | null {
  const value = raw?.trim() ?? "";
  if (value === "") return null;
  const match = /^(phc_\w+)\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/.exec(value);
  if (!match) throw new Error("SITE_SURVEY must be <PostHog project key>/<survey id>");
  return { key: match[1]!, id: match[2]! };
}

/** Where PostHog's script and API live (US cloud). */
export const POSTHOG_ASSETS = "https://us-assets.i.posthog.com";
export const POSTHOG_API = "https://us.i.posthog.com";

/**
 * public/_headers for a build with a survey: the content security policy also
 * allows PostHog's script and API, and nothing else.
 */
export function withSurveyCsp(headers: string): string {
  const out = headers
    .replace("script-src 'self'", `script-src 'self' ${POSTHOG_ASSETS}`)
    .replace("connect-src 'self'", `connect-src 'self' ${POSTHOG_ASSETS} ${POSTHOG_API}`);
  if (out.split(POSTHOG_ASSETS).length !== 3) throw new Error("no policy to extend in _headers");
  return out;
}

/** The apps this build signs in to people's cloud storage as (src/cloud), by service. */
export interface CloudConfig {
  google: string | null;
  dropbox: string | null;
}

/**
 * SITE_GOOGLE_CLIENT_ID and SITE_DROPBOX_APP_KEY turn on Sync with Google
 * Drive and with Dropbox (docs/cloud-sync.md). Both are public ids, in the
 * address of the page that asks for permission; the apps have secrets too,
 * which this site has no use for and must never be given.
 */
export function cloudConfig(google: string | undefined, dropbox: string | undefined): CloudConfig {
  const read = (name: string, raw: string | undefined, pattern: RegExp) => {
    const value = raw?.trim() ?? "";
    if (value === "") return null;
    if (!pattern.test(value)) throw new Error(`${name} doesn't look like one`);
    return value;
  };
  return {
    google: read("SITE_GOOGLE_CLIENT_ID", google, /^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/),
    dropbox: read("SITE_DROPBOX_APP_KEY", dropbox, /^[a-z0-9]{10,20}$/),
  };
}

/** The addresses each service's API is called at. */
const CLOUD_API: Readonly<Record<keyof CloudConfig, string>> = {
  google: "https://www.googleapis.com",
  dropbox: "https://api.dropboxapi.com https://content.dropboxapi.com",
};

/** public/_headers for a build with cloud sync: calls to those APIs, and no script of theirs. */
export function withCloudCsp(headers: string, config: CloudConfig): string {
  const addresses = (["google", "dropbox"] as const)
    .filter((service) => config[service] !== null)
    .map((service) => CLOUD_API[service]);
  if (addresses.length === 0) return headers;
  const out = headers.replace("connect-src 'self'", `connect-src 'self' ${addresses.join(" ")}`);
  if (out === headers) throw new Error("no policy to extend in _headers");
  return out;
}
