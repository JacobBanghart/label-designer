/** A new id for every build, set in vite.config.ts and shared with the service worker. */
declare const __BUILD_ID__: string;

/**
 * The real site's origin when this build is a test copy of it (SITE_LIVE_ORIGIN
 * in vite.config.ts), else "". Set on the staging site only.
 */
declare const __LIVE_ORIGIN__: string;
