# Self-hosting

The build is a static bundle, so anything that serves files works. Whatever
you use, carry over the security headers (including the CSP), serve `.mjs` as
JavaScript (pdf.js loads its worker as a module), cache `/assets/` forever and
revalidate the HTML pages. Both setups below already do.

The build has a landing page at `/` (`index.html`) with a translated copy per
language (`/de/`, `/fr/`, ... `/zh-hans/`), the editor at `/app` (`app.html`,
served without the extension) and a not-found page (`404.html`). Answer unknown paths with `404.html` and a 404 status, and
redirect the old `/why` to `/`, as both setups below do. `public/_redirects`
and `deploy/nginx.conf` hold the rules.

Set `SITE_ORIGIN` (for example `https://labels.example.com`) when you build
for a known address: the landing page then gets its canonical link and
absolute share-preview URLs, and the build writes a `sitemap.xml`. Without it
those are left out, which is right for an image anyone can serve anywhere.
Set `SITE_NOINDEX=1` for a test or staging copy: every page gets a robots
`noindex` tag and no sitemap is written, so it stays out of search results. Add
`SITE_LIVE_ORIGIN` (the real site's origin) and its pages also say they're a
test copy and link there. With Docker, pass any of them as a build
argument (`docker build --build-arg SITE_ORIGIN=https://labels.example.com .`).

A browser that already has saved labels skips the landing page and goes
straight to `/app` (`public/skip-to-app.js`), unless it came from a link on
the site or the address ends in `?home`.

Your copy sends no printer stats: see [Printer stats](#printer-stats) to
turn them on with your own PostHog project.

`/hosting.json` is optional. A host that sponsors the public instance writes
`{"sponsor":"ferrix"}` there, and the app then shows a "Powered by"
line. Leave it out on your own copy; any 404 means "no sponsor". Donate links
appear only once `DONATE_URL` in `src/site/links.ts` is set.

## Cloudflare Workers

The public instance runs on Cloudflare Workers static assets. `wrangler.jsonc`
serves `dist/`, answering unknown paths with `404.html`, and `public/_headers` (copied
into `dist/` by the build) sets the headers. To run your own copy, change the
custom-domain route in `wrangler.jsonc` to your hostname (or remove `routes` and
set `workers_dev` to `true`), then:

```sh
vp build
npx wrangler deploy
```

CI does the same on every push to `main`, with a `CLOUDFLARE_API_TOKEN` that
may edit Workers scripts and Workers routes, plus `CLOUDFLARE_ACCOUNT_ID`.

The Worker script in `src/worker/` runs only for `/ingest` (the
printer stats); every other path is served straight from `dist/`. Without a
`POSTHOG_KEY` secret it answers 204 and sends nothing.

## Docker

Every push to `main` publishes a ready image to GitHub's registry, as
`ghcr.io/jacobbanghart/label-designer` with the tags `latest`,
`sha-<commit>` and, for releases, the version (`1.2.3`):

```sh
docker run -p 8080:8080 ghcr.io/jacobbanghart/label-designer:latest
```

Then open `http://localhost:8080`. To build it yourself instead:

```sh
docker build -t label-designer .
docker run -p 8080:8080 label-designer
```

The image is nginx on port 8080, running as a non-root user (uid 101). It
works with a read-only root filesystem as long as `/tmp` is writable (a
tmpfs), and needs no Linux capabilities. It has a `HEALTHCHECK`.

## docker-compose

No volumes and no settings are needed, because the app has no server-side
state at all (and sends no stats; see [Printer stats](#printer-stats)):

```yaml
services:
  label-designer:
    image: ghcr.io/jacobbanghart/label-designer:latest
    ports:
      - "8080:8080"
    restart: unless-stopped
    read_only: true
    tmpfs:
      - /tmp
    cap_drop:
      - ALL
    security_opt:
      - no-new-privileges:true
```

That is `deploy/docker-compose.yml`, so from a checkout:

```sh
docker compose -f deploy/docker-compose.yml up -d
```

`scripts/container-smoke.sh <image>` checks a running image's headers and
routes; CI runs it before every publish.

**Hosting sponsor (optional).** With `HOSTING_SPONSOR=<id>` (lowercase
letters, digits and dashes) the container serves `/hosting.json` as
`{"sponsor":"<id>"}`, which the app reads to credit whoever sponsors that
copy's hosting. Leave it unset on your own server: the file is then absent.
`deploy/ferrix/compose.yaml` is the public copy's own stack, which sets it.

## Printer stats

The official site, nobslabels.com, counts anonymous usage and printer stats and sends
anonymous crash reports ([docs/telemetry.md](telemetry.md) lists every
field). **Every other build sends nothing**: the published Docker image, a `vp build` of your own, and
the staging site are built without `SITE_TELEMETRY`, so the sending code is
left out of the bundle, the app shows no notice or switch, and the landing
page says nothing is counted.

If you want the same stats and crash reports for your own copy, they go to
**your own** [PostHog](https://posthog.com) project, never to ours:

1. Build with `SITE_TELEMETRY=1`. The landing page then describes the stats
   ("this site counts..."), and the editor shows the first-visit notice and
   the switch in its Printer tab.
2. Give the server your PostHog project API key as `POSTHOG_KEY`, and, for
   PostHog's EU cloud or your own PostHog, its address as `POSTHOG_HOST`
   (default `https://us.i.posthog.com`).

**Cloudflare Workers:**

```sh
SITE_TELEMETRY=1 vp build
npx wrangler secret put POSTHOG_KEY      # your project's API key
npx wrangler deploy                      # POSTHOG_HOST as a var or secret, if not US cloud
```

**Docker:**

```sh
docker build --build-arg SITE_TELEMETRY=1 -t label-designer .
docker run -p 8080:8080 -e POSTHOG_KEY=<your key> label-designer
# add -e POSTHOG_HOST=https://eu.i.posthog.com for the EU cloud
```

At start-up, `deploy/docker-entrypoint.d/45-ingest.sh` writes the `/ingest`
route: a bare 204 without a key, or with one, nginx's JavaScript module
checks each event against the allowlist (`deploy/ingest.js`) and forwards it
with none of the visitor's headers. The browser only ever talks to your own
server, so the CSP stays `connect-src 'self'`. Both the Worker and nginx turn
PostHog's person profiles and GeoIP lookup off.

**Feedback form (optional, Cloudflare only).** Feedback opens this project's
GitHub issues. To use a PostHog survey of your own instead, create one with
the presentation "API", turn surveys on in your PostHog project, and add
`SITE_SURVEY=<project API key>/<survey id>` to the `SITE_TELEMETRY=1` build
(US cloud only). The build then adds PostHog's two addresses to the content
security policy in `dist/_headers`, and the landing page says so. nginx's
policy is not changed, so the Docker image has no such option.

**Readable crash reports (optional).** A `SITE_TELEMETRY=1` build also
writes source maps beside the bundle (with no `sourceMappingURL` comment).
They are never meant to be served: the Docker image deletes them, and on
Cloudflare delete them before `wrangler deploy`. To have PostHog show
crash report stacks in your source, upload them first with a PostHog
personal API key that can write error tracking data, then delete them:

```sh
SITE_TELEMETRY=1 vp build
export POSTHOG_CLI_API_KEY=<personal API key> POSTHOG_CLI_PROJECT_ID=<project id>
bunx @posthog/cli@0.20.2 sourcemap inject --directory dist
bunx @posthog/cli@0.20.2 sourcemap upload --directory dist
scripts/remove-sourcemaps.sh dist        # deletes the maps, fails if any is left
npx wrangler deploy
```

`inject` changes the bundle files (it tags each with a chunk id), so deploy
the files it changed. Without this, crash reports still arrive, with
minified stacks.

## Kubernetes

`deploy/kubernetes/label-designer.yaml` has a Namespace, Deployment,
Service, Traefik `IngressRoute`, and cert-manager `Certificate`. Point `image:` at wherever you publish the
image built from the repo-root `Dockerfile`, and adjust the hostname/issuer
to your own ingress setup.
