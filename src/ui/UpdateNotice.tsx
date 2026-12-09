/**
 * "A new version is ready": shown in an open tab once the service worker has
 * downloaded a newer build (appUpdate.ts). Unlike a toast it stays until it is
 * answered -- an update notice that times out is one nobody sees -- but it
 * never acts by itself: Reload is the user's call.
 */

import type { AppUpdate } from "./appUpdate.ts";

export function UpdateNotice({ update }: { update: AppUpdate }) {
  return (
    // Always mounted, so the live region announces the notice when it appears.
    <div className="toast-region" role="status" aria-live="polite">
      {update.ready && (
        <div className="toast update-notice">
          <span className="status-icon" aria-hidden="true">
            ↻
          </span>
          <span className="toast-message">A new version of Label Designer is ready.</span>
          <button type="button" className="toast-action" onClick={update.apply}>
            Reload
          </button>
          <button
            type="button"
            className="toast-close"
            aria-label="Not now"
            title="Not now: the new version opens next time"
            onClick={update.dismiss}
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}
