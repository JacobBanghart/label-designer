/**
 * The /why page's script (why.html). The page is plain HTML and reads fine
 * without it; this only adds what depends on configuration: the donate link
 * (DONATE_URL) and the "Hosting sponsored by" line (hosting.ts). It also
 * registers the service worker, so a first visit that lands here keeps the
 * whole app, this page included, for offline use.
 */

import "../ui/app.css";
import "./landing.css";

import { type HostingSponsor, loadHosting, readStoredHosting } from "../site/hosting.ts";
import { DONATE_URL, FERRIX_URL } from "../site/links.ts";

function link(href: string, text: string, rel?: string): HTMLAnchorElement {
  const a = document.createElement("a");
  a.href = href;
  a.textContent = text;
  if (rel) a.rel = rel;
  return a;
}

const donate = document.getElementById("why-donate");
if (donate && DONATE_URL) {
  donate.append(link(DONATE_URL, "Donate", "noopener"));
  donate.hidden = false;
}

const sponsorSlot = document.getElementById("why-sponsor");
function showSponsor(sponsor: HostingSponsor | null) {
  if (!sponsorSlot) return;
  sponsorSlot.replaceChildren();
  sponsorSlot.hidden = sponsor !== "ferrix";
  if (sponsor === "ferrix") {
    sponsorSlot.append("Hosting sponsored by ", link(FERRIX_URL, "Ferrix", "sponsored noopener"));
  }
}
showSponsor(readStoredHosting());
void loadHosting().then(showSponsor);

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch(() => {
    // No offline copy (private window, storage blocked): the page still works.
  });
}
