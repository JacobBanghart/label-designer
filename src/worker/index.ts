/**
 * The site's Worker on Cloudflare: one job, /ingest, the anonymous printer
 * stats (ingest.ts).
 *
 * Everything else is static assets. wrangler.jsonc runs this script first
 * only for /ingest (assets.run_worker_first); every other path is served
 * straight from ./dist with public/_headers and public/_redirects, as before.
 *
 * Only the default export: the Workers runtime takes every named export of
 * the entry module for a handler, and refuses to start on anything else.
 */

import { handleIngest, INGEST_PATH, type Context, type Env } from "./ingest.ts";

export default {
  fetch(request: Request, env: Env, ctx: Context): Promise<Response> {
    if (new URL(request.url).pathname === INGEST_PATH) return handleIngest(request, env, ctx);
    // Not reached while run_worker_first lists only /ingest; kept so any
    // other path is the static assets' answer, 404 page included.
    return env.ASSETS.fetch(request);
  },
};
