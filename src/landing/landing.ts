/**
 * The landing page's script (index.html, and its translations at /de/ etc.).
 * The page is plain HTML and reads fine without it; this only adds what depends on configuration: the donate link
 * (DONATE_URL) and the "Powered by" credit (hosting.ts). It also
 * registers the service worker, so a first visit that lands here keeps the
 * whole app, this page included, for offline use.
 */

import "../ui/base.css";
import "./landing.css";

import { type HostingSponsor, loadHosting, readStoredHosting } from "../site/hosting.ts";
import { DONATE_URL, FERRIX_LOGO, FERRIX_URL, SOURCE_URL } from "../site/links.ts";
import { LOCALES } from "../i18n/locales.ts";
import { HAS_SURVEY, openFeedback } from "../site/feedback.ts";
import { countAction, countPageView } from "../site/usageStats.ts";
import { openDroppedFiles } from "./dropFile.ts";

countPageView("landing", LOCALES.find((l) => l === document.documentElement.lang) ?? "en");

document.addEventListener("click", (event) => {
  const anchor = event.target instanceof Element ? event.target.closest("a") : null;
  if (!anchor) return;
  if (anchor.pathname === "/app") countAction("open_editor");
  else if (anchor.href === SOURCE_URL) countAction("view_source");
});

openDroppedFiles();

// A plain link to the project's issues, unless this build has the survey.
const feedback = document.getElementById("why-feedback");
if (HAS_SURVEY && feedback instanceof HTMLAnchorElement) {
  feedback.addEventListener("click", (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    void openFeedback().then((opened) => {
      if (!opened) location.assign(feedback.href);
    });
  });
}

function link(href: string, text: string, rel?: string): HTMLAnchorElement {
  const a = document.createElement("a");
  a.href = href;
  a.textContent = text;
  if (rel) a.rel = rel;
  return a;
}

// The words come from the page itself (data-label, data-template), which the
// build translates with the rest of it (src/landing/localize.ts).
const donate = document.getElementById("why-donate");
if (donate && DONATE_URL) {
  donate.append(link(DONATE_URL, donate.dataset.label ?? "Donate", "noopener"));
  donate.hidden = false;
}

const sponsorSlot = document.getElementById("why-sponsor");
function showSponsor(sponsor: HostingSponsor | null) {
  if (!sponsorSlot) return;
  sponsorSlot.replaceChildren();
  sponsorSlot.hidden = sponsor !== "ferrix";
  if (sponsor === "ferrix") {
    const [before = "", after = ""] = (
      sponsorSlot.dataset.template ?? "Powered by {sponsor}"
    ).split("{sponsor}");
    const logo = document.createElement("img");
    logo.className = "sponsor-logo";
    Object.assign(logo, FERRIX_LOGO);
    const credit = link(FERRIX_URL, "", "sponsored noopener");
    credit.append(logo);
    sponsorSlot.append(before, credit, after);
  }
}
showSponsor(readStoredHosting());
void loadHosting().then(showSponsor);

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch(() => {
    // No offline copy (private window, storage blocked): the page still works.
  });
}
