/**
 * A first visit's one-line introduction: what this is, and where the pitch
 * and privacy statement live. Sits with the other notices in the canvas's
 * corner, never over the work, and once closed stays closed in this browser.
 */

import { PRIVACY_PATH, LANDING_PATH } from "../site/links.ts";
import { HostingSponsorLine } from "./AboutLinks.tsx";
import { usePersistentFlag } from "./usePersistentFlag.ts";
import { useHostingSponsor } from "./useHostingSponsor.ts";

export const INTRO_DISMISSED_KEY = "label-designer:intro-dismissed";

export function IntroCard() {
  const [dismissed, setDismissed] = usePersistentFlag(INTRO_DISMISSED_KEY, false);
  const sponsor = useHostingSponsor();
  if (dismissed) return null;
  return (
    <aside className="toast intro-card" aria-label="About No BS Labels">
      <span className="toast-message">
        <strong>No BS Labels</strong> designs and prints thermal labels in your browser. Free, no
        account, no tracking.{" "}
        <span className="intro-links">
          <a href={LANDING_PATH} target="_blank" rel="noopener">
            Why
          </a>
          {" · "}
          <a href={PRIVACY_PATH} target="_blank" rel="noopener">
            Privacy
          </a>
        </span>
        {sponsor === "ferrix" && (
          <>
            <br />
            <HostingSponsorLine />
          </>
        )}
      </span>
      <button
        type="button"
        className="toast-close"
        aria-label="Close introduction"
        title="Close"
        onClick={() => setDismissed(true)}
      >
        ×
      </button>
    </aside>
  );
}
