/**
 * "A new version is ready": shown in an open tab once the service worker has
 * downloaded a newer build (appUpdate.ts). Unlike a toast it stays until it is
 * answered -- an update notice that times out is one nobody sees -- but it
 * never acts by itself: Reload is the user's call.
 */

import { useT } from "../i18n/react.ts";
import type { AppUpdate } from "./appUpdate.ts";

export function UpdateNotice({ update }: { update: AppUpdate }) {
  const t = useT();
  return (
    // Always mounted, so the live region announces the notice when it appears.
    <div className="toast-region" role="status" aria-live="polite">
      {update.ready && (
        <div className="toast update-notice">
          <span className="status-icon" aria-hidden="true">
            ↻
          </span>
          <span className="toast-message">{t("canvas.update.ready")}</span>
          <button type="button" className="toast-action" onClick={update.apply}>
            {t("canvas.update.reload")}
          </button>
          <button
            type="button"
            className="toast-close"
            aria-label={t("canvas.update.notNow")}
            title={t("canvas.update.notNowTitle")}
            onClick={update.dismiss}
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}
