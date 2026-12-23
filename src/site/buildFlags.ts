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
