/**
 * The editor's "about" line: what this is, where its privacy statement is,
 * the source, and -- only when they apply -- the donate link (DONATE_URL) and
 * the hosting sponsor (hosting.ts). Sits at the foot of the help dialog.
 *
 * Pages outside the editor open in a new tab, so following one never drops
 * the open label's undo history.
 */

import {
  DONATE_URL,
  FERRIX_LOGO,
  FERRIX_URL,
  privacyPage,
  SOURCE_URL,
  landingPage,
} from "../site/links.ts";
import { rich, useLocale, useT } from "../i18n/react.ts";
import { useHostingSponsor } from "./useHostingSponsor.ts";

export function AboutLinks({ onFeedback }: { onFeedback: () => void }) {
  const t = useT();
  const locale = useLocale();
  const sponsor = useHostingSponsor();
  return (
    <footer className="about-links">
      <span>{t("app.about.line")}</span>
      <a href={landingPage(locale)} target="_blank" rel="noopener">
        {t("app.about.why")}
      </a>
      <a href={privacyPage(locale)} target="_blank" rel="noopener">
        {t("app.about.privacy")}
      </a>
      <a href={SOURCE_URL} target="_blank" rel="noopener">
        {t("app.about.source")}
      </a>
      <button type="button" className="link-button" onClick={onFeedback}>
        {t("app.feedback.button")}
      </button>
      {DONATE_URL && (
        <a href={DONATE_URL} target="_blank" rel="noopener">
          {t("app.about.donate")}
        </a>
      )}
      {sponsor === "ferrix" && <HostingSponsorLine />}
    </footer>
  );
}

/** "Powered by" and Ferrix's logo: a credit, not an ad. Only where Ferrix hosts. */
export function HostingSponsorLine() {
  const t = useT();
  return (
    <span className="hosting-sponsor">
      {rich(t("app.about.sponsor"), {
        link: () => (
          <a href={FERRIX_URL} target="_blank" rel="sponsored noopener">
            <img
              className="sponsor-logo"
              src={FERRIX_LOGO.src}
              alt={FERRIX_LOGO.alt}
              width={FERRIX_LOGO.width}
              height={FERRIX_LOGO.height}
            />
          </a>
        ),
      })}
    </span>
  );
}
