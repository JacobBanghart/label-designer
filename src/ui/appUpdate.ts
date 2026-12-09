/**
 * The page's side of the service worker (src/serviceWorker/sw.js): register
 * it, look for new versions in the background, and say when one is ready.
 *
 * A new version never replaces the running one by itself. The page offers
 * "Reload" and swaps only when asked: a reload drops undo history and the
 * selection, which is not something to do to someone mid-edit, even though
 * the label itself is saved.
 */

import { useCallback, useEffect, useRef, useState } from "react";

/** This build's id, shared with its service worker (vite.config.ts). */
export const BUILD_ID: string = __BUILD_ID__;

/**
 * How often an open tab asks the server for a new version. Cheap: the browser
 * fetches sw.js (a few KB) and compares it byte for byte. Hourly was too slow
 * -- a tab kept in front never fires visibilitychange, so a deploy could go
 * unnoticed for the better part of an hour.
 */
export const UPDATE_CHECK_MS = 5 * 60 * 1000;

/** Focus, coming online and the timer can arrive together; one check covers them. */
export const MIN_CHECK_GAP_MS = 30 * 1000;

/** The build a waiting worker holds, or null if it does not answer. */
function workerBuild(worker: ServiceWorker): Promise<string | null> {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => resolve(null), 2000);
    channel.port1.onmessage = (event) => {
      clearTimeout(timer);
      resolve(typeof event.data === "string" ? event.data : null);
    };
    worker.postMessage({ type: "version" }, [channel.port2]);
  });
}

/**
 * What to do about a worker that has installed and is waiting:
 *  - "adopt": it holds the build this page is already running (pages are
 *    fetched network-first, so a fresh visit can be ahead of its worker).
 *    Let it take over now; nothing on screen changes.
 *  - "offer": it holds a newer build. Say so and wait to be asked.
 */
export function waitingAction(waitingBuild: string | null, pageBuild: string): "adopt" | "offer" {
  return waitingBuild === pageBuild ? "adopt" : "offer";
}

export interface AppUpdate {
  /** A new version is downloaded and ready. */
  ready: boolean;
  /** Switch to it: the page reloads once the new version has taken over. */
  apply: () => void;
  /** Hide the notice for this tab; the new version opens next time anyway. */
  dismiss: () => void;
}

/**
 * Registers the service worker in a production build and reports when a new
 * version is ready. `onFirstInstall` runs once, the first time the app is
 * saved for offline use in this browser.
 */
export function useAppUpdate(onFirstInstall?: () => void): AppUpdate {
  /**
   * The newer build on offer: still waiting to take over, or already in
   * charge because another tab, opened on it, let it take over (that tab was
   * already running it). This tab runs the old build either way until it
   * reloads; the old build's files stay cached for it (sw.js).
   */
  const [pending, setPending] = useState<ServiceWorker | "active" | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const firstInstalled = useRef(onFirstInstall);
  firstInstalled.current = onFirstInstall;
  /** Set by apply(): the next change of worker is the one asked for. */
  const reloading = useRef(false);

  useEffect(() => {
    if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
    const container = navigator.serviceWorker;
    let registration: ServiceWorkerRegistration | null = null;
    let disposed = false;
    /** Set once registered: no worker yet at all, so the one now installing is the first. */
    let firstInstall = false;

    const consider = async (worker: ServiceWorker | null) => {
      // Waiting means "installed, and an older worker still controls a tab";
      // with no controller there is nothing to replace.
      if (!worker || !container.controller || disposed) return;
      const action = waitingAction(await workerBuild(worker), BUILD_ID);
      if (disposed) return;
      if (action === "adopt") worker.postMessage({ type: "skipWaiting" });
      else setPending(worker);
    };

    const follow = (installing: ServiceWorker | null) => {
      installing?.addEventListener("statechange", () => {
        if (installing.state === "installed") void consider(installing);
      });
    };
    const watch = (reg: ServiceWorkerRegistration) => {
      void consider(reg.waiting);
      // register() runs its own update check, so a new worker can already be
      // installing before this listener exists: its updatefound has fired.
      follow(reg.installing);
      reg.addEventListener("updatefound", () => follow(reg.installing));
    };

    const controllerChanged = async () => {
      if (reloading.current) {
        location.reload();
        return;
      }
      // The first worker claims the page once it has the app cached.
      if (firstInstall) {
        firstInstall = false;
        firstInstalled.current?.();
        return;
      }
      const controller = container.controller;
      if (!controller) return;
      const build = await workerBuild(controller);
      if (!disposed && waitingAction(build, BUILD_ID) === "offer") setPending("active");
    };
    const onControllerChange = () => void controllerChanged();
    container.addEventListener("controllerchange", onControllerChange);

    let lastCheck = 0;
    const check = () => {
      const reg = registration;
      if (!reg || document.visibilityState !== "visible") return;
      if (Date.now() - lastCheck < MIN_CHECK_GAP_MS) return;
      lastCheck = Date.now();
      // Then look again at whatever is waiting: one found earlier and passed
      // over (a check while this tab was busy) still deserves the notice.
      void reg
        .update()
        .then(() => consider(reg.waiting))
        .catch(() => {});
    };

    container
      .register("/sw.js")
      .then((reg) => {
        if (disposed) return;
        registration = reg;
        // Not merely "no controller": a hard reload also leaves the page
        // uncontrolled while a worker is active.
        firstInstall = container.controller === null && reg.active === null;
        watch(reg);
      })
      .catch(() => {
        // No offline copy (private window, storage blocked): the app still
        // works online exactly as before.
      });

    const interval = setInterval(check, UPDATE_CHECK_MS);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    window.addEventListener("online", check);
    return () => {
      disposed = true;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
      window.removeEventListener("online", check);
      container.removeEventListener("controllerchange", onControllerChange);
    };
  }, []);

  const apply = useCallback(() => {
    if (pending === "active") {
      location.reload();
    } else if (pending) {
      reloading.current = true;
      pending.postMessage({ type: "skipWaiting" });
    }
  }, [pending]);

  const dismiss = useCallback(() => setDismissed(true), []);

  return { ready: pending !== null && !dismissed, apply, dismiss };
}
