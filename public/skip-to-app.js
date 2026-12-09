/*
 * Landing page (index.html, at /): people who already use the editor skip
 * the pitch and land in it, so a bookmark of the bare domain still opens
 * straight into their labels.
 *
 * Loaded as a plain, blocking script from <head> (the CSP allows no inline
 * script), so the redirect happens before the page paints. It stays on the
 * landing page when:
 * - this browser has no saved labels (every first visit, and every crawler);
 * - the visit came from this site, such as the editor's "Why" link;
 * - the address asks for it with ?home.
 */
(function () {
  try {
    if (/[?&]home(=|&|$)/.test(location.search)) return;
    if (document.referrer) {
      if (new URL(document.referrer).origin === location.origin) return;
    }
    // The label library (src/storage/library.ts), or the older single-label
    // key it was imported from. Not parsed: only whether anything is there.
    var library = localStorage.getItem("label-designer:library");
    var saved =
      (library !== null && library !== "{}") ||
      localStorage.getItem("label-designer:current") !== null;
    if (saved) location.replace("/app" + location.hash);
  } catch {
    // Storage blocked or an odd referrer: show the landing page.
  }
})();
