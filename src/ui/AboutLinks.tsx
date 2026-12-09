/**
 * The editor's "about" line: what this is, where its privacy statement is,
 * the source, and -- only when they apply -- the donate link (DONATE_URL) and
 * the hosting sponsor (hosting.ts). Sits at the foot of the help dialog.
 *
 * Pages outside the editor open in a new tab, so following one never drops
 * the open label's undo history.
 */

import { DONATE_URL, FERRIX_URL, PRIVACY_PATH, SOURCE_URL, LANDING_PATH } from "../site/links.ts";
import { useHostingSponsor } from "./useHostingSponsor.ts";

export function AboutLinks() {
  const sponsor = useHostingSponsor();
  return (
    <footer className="about-links">
      <span>No BS Labels: free, MIT licensed</span>
      <a href={LANDING_PATH} target="_blank" rel="noopener">
        Why
      </a>
      <a href={PRIVACY_PATH} target="_blank" rel="noopener">
        Privacy
      </a>
      <a href={SOURCE_URL} target="_blank" rel="noopener">
        Source
      </a>
      {DONATE_URL && (
        <a href={DONATE_URL} target="_blank" rel="noopener">
          Donate
        </a>
      )}
      {sponsor === "ferrix" && <HostingSponsorLine />}
    </footer>
  );
}

/** "Hosting sponsored by Ferrix": a credit, not an ad. Only where Ferrix hosts. */
export function HostingSponsorLine() {
  return (
    <span className="hosting-sponsor">
      Hosting sponsored by{" "}
      <a href={FERRIX_URL} target="_blank" rel="sponsored noopener">
        Ferrix
      </a>
    </span>
  );
}
