/**
 * The app's service worker: keeps a copy of the whole app on the device, so it
 * opens instantly and works with no network at all, and fetches each new
 * version in the background.
 *
 * NOT bundled. This file is a template: the build (serviceWorkerPlugin in
 * vite.config.ts) fills in the two placeholders below and writes it to
 * dist/sw.js. Every build gets a new BUILD_ID, so every deploy is a new worker
 * and the browser installs it beside the old one.
 *
 * Update flow: the new worker caches the new version, then WAITS. A tab open
 * on the old version keeps working from the old cache (its lazily loaded
 * chunks -- the PDF reader -- included, even though the server no longer has
 * them), and the page offers "Reload" (src/ui/appUpdate.ts). Only when asked,
 * or when every old tab is gone, does the new worker take over; it keeps the
 * previous build's files a while longer (KEEP_PREVIOUS). Nothing is ever
 * swapped under someone mid-edit.
 *
 * Pages are fetched network-first, so anyone online always opens the newest
 * version; the cached copy is the fallback for offline or a network that has
 * not answered in NAVIGATION_TIMEOUT_MS. Everything else is fingerprinted
 * (assets/index-<hash>.js), so a cached copy is never stale: cache first.
 */

const BUILD_ID = "__BUILD_ID__";
/** Every file of this build, as site paths; "/" stands for index.html. */
const PRECACHE = /** @type {string[]} */ (JSON.parse("__PRECACHE__"));

const CACHE = `label-designer-${BUILD_ID}`;
const NAVIGATION_TIMEOUT_MS = 3000;

self.addEventListener("install", (event) => {
  // cache: "reload" so the copies come from the server, not the HTTP cache.
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) =>
        cache.addAll(PRECACHE.map((path) => new Request(path, { cache: "reload" }))),
      ),
  );
});

/**
 * Builds whose files are kept besides this one. A tab can still be running the
 * previous build -- another tab, opened on this one, let it take over -- and
 * that tab loads chunks lazily (the PDF reader) that the server no longer has.
 */
const KEEP_PREVIOUS = 1;

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => {
        // keys() lists caches oldest first.
        const older = keys.filter((key) => key.startsWith("label-designer-") && key !== CACHE);
        const stale = older.slice(0, Math.max(0, older.length - KEEP_PREVIOUS));
        return Promise.all(stale.map((key) => caches.delete(key)));
      })
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  const type = event.data && event.data.type;
  if (type === "skipWaiting") self.skipWaiting();
  // Which build this worker holds, so a page already on it can take it over
  // silently instead of offering an update it already has.
  if (type === "version" && event.ports[0]) event.ports[0].postMessage(BUILD_ID);
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(navigate(request));
    return;
  }
  event.respondWith(cacheFirst(request));
});

/** The newest page from the network, or this build's copy when that fails or stalls. */
async function navigate(request) {
  const cache = await caches.open(CACHE);
  const fromNetwork = fetch(request).then((response) => {
    // Kept for offline only when it is the app's page, not an error.
    if (response.ok) void cache.put("/", response.clone());
    return response;
  });
  const timeout = new Promise((resolve) => setTimeout(resolve, NAVIGATION_TIMEOUT_MS, null));
  try {
    const response = await Promise.race([fromNetwork, timeout]);
    if (response) return response;
  } catch {
    // Offline: fall through to the copy.
  }
  const cached = await caches.match("/", { ignoreVary: true });
  return cached ?? fromNetwork;
}

/**
 * A cached copy from any of this origin's caches -- an old tab's chunk is in
 * the old cache -- else the network, keeping what this build is missing (a
 * page fetched network-first can be newer than this worker).
 */
async function cacheFirst(request) {
  // ignoreVary: a server may send "Vary: Origin", and module scripts and
  // fonts are requested with an Origin the precache requests did not have.
  // These files are the same whoever asks.
  const cached = await caches.match(request, { ignoreVary: true });
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok && new URL(request.url).pathname.startsWith("/assets/")) {
    const cache = await caches.open(CACHE);
    void cache.put(request, response.clone());
  }
  return response;
}
