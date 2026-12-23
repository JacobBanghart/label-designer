/**
 * Asks the browser to keep this site's saved labels even when the disk fills
 * up (persistent storage): by default a browser may clear them then without
 * asking. Chrome, Edge and Safari decide on their own, silently. Firefox asks
 * the person, which would interrupt their first label, so it isn't asked.
 */

import { browserFamily } from "../site/telemetry.ts";

let asked = false;

export function keepSavedLabels(): void {
  if (asked || typeof navigator === "undefined") return;
  asked = true;
  if (browserFamily(navigator.userAgent) === "firefox") return;
  navigator.storage?.persist?.().catch(() => {
    // Refused or unavailable: labels are saved as before.
  });
}
