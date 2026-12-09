/**
 * A first visit's one-line introduction: what this is, and where the pitch
 * and privacy statement live. Sits with the other notices in the canvas's
 * corner, never over the work, and once closed stays closed in this browser.
 */

import { rich, useLocale, useT } from "../i18n/react.ts";
import { privacyPage, landingPage } from "../site/links.ts";
import { HostingSponsorLine } from "./AboutLinks.tsx";
import { usePersistentFlag } from "./usePersistentFlag.ts";
import { useHostingSponsor } from "./useHostingSponsor.ts";

export const INTRO_DISMISSED_KEY = "label-designer:intro-dismissed";

export function IntroCard() {
  const t = useT();
  const locale = useLocale();
  const [dismissed, setDismissed] = usePersistentFlag(INTRO_DISMISSED_KEY, false);
  const sponsor = useHostingSponsor();
  if (dismissed) return null;
  return (
    <aside className="toast intro-card" aria-label={t("app.intro.label")}>
      <span className="toast-message">
        {rich(t("app.intro.text"), { strong: (text) => <strong>{text}</strong> })}{" "}
        <span className="intro-links">
          <a href={landingPage(locale)} target="_blank" rel="noopener">
            {t("app.about.why")}
          </a>
          {" · "}
          <a href={privacyPage(locale)} target="_blank" rel="noopener">
            {t("app.about.privacy")}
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
        aria-label={t("app.intro.close")}
        title={t("app.close")}
        onClick={() => setDismissed(true)}
      >
        ×
      </button>
    </aside>
  );
}
