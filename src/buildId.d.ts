/** A new id for every build, set in vite.config.ts and shared with the service worker. */
declare const __BUILD_ID__: string;

/**
 * The real site's origin when this build is a test copy of it (SITE_LIVE_ORIGIN
 * in vite.config.ts), else "". Set on the staging site only.
 */
declare const __LIVE_ORIGIN__: string;

/**
 * Whether this build sends the anonymous printer stats (SITE_TELEMETRY in
 * vite.config.ts; src/site/telemetry.ts). Set on the official site only.
 */
declare const __TELEMETRY__: boolean;

/** The survey behind the Feedback button (SITE_SURVEY in vite.config.ts), or null. */
declare const __SURVEY__: { key: string; id: string } | null;

/** The apps behind Sync (SITE_GOOGLE_CLIENT_ID, SITE_DROPBOX_APP_KEY), each null when off. */
declare const __CLOUD__: { google: string | null; dropbox: string | null };
