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
