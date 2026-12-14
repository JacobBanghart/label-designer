# syntax=docker/dockerfile:1

# --- Build stage -----------------------------------------------------------
# Package manager: Bun. Bun is used only to resolve/install dependencies and
# produce a lockfile -- NOT to execute the build. Vite+ (`vp`) is a Node
# script (`node_modules/vite-plus/bin/vp`, shebang `#!/usr/bin/env node`);
# it does not run on the Bun runtime. So this stage installs with `bun
# install` and then invokes the installed script directly with `node`.
#
# The pnpm catalog that previously blocked this has been inlined: `vite` and
# `vite-plus` now carry concrete specifiers in package.json, `overrides` moved
# there too, and pnpm-workspace.yaml is gone. `bun install` resolves cleanly
# and bun.lock is committed.
# The build stage runs on the build machine's own platform: its output is static
# files, the same for every platform. Only the nginx stage below is per
# platform, and it has no RUN steps, so a multi-platform build (amd64 + arm64)
# needs no emulation.
FROM --platform=$BUILDPLATFORM oven/bun:1-alpine AS build

# vp is a Node script; Bun's runtime is not a substitute for it.
RUN apk add --no-cache nodejs

WORKDIR /app

# --ignore-scripts: package.json's "prepare" script runs `vp config`, which
# sets a local git hooksPath. That's meaningless in a build container (no
# .git is copied in -- see .dockerignore -- and there's nothing to configure
# hooks for), and without it the install fails outright since there's no
# git binary on this image either. Verified this is the fix, not just a
# workaround, by reproducing the failure and the fix on the equivalent pnpm
# install path (same lifecycle script, package-manager-agnostic).
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --ignore-scripts

COPY . .
# Optional: the copy's public address (canonical links, sitemap), whether to
# keep it out of search results, and the real site a test copy points to. See
# SITE_ORIGIN, SITE_NOINDEX and SITE_LIVE_ORIGIN in vite.config.ts. Unset, the
# image suits any host.
ARG SITE_ORIGIN=""
ARG SITE_NOINDEX=""
ARG SITE_LIVE_ORIGIN=""
# Anonymous printer stats (docs/telemetry.md): off. SITE_TELEMETRY=1 turns on
# the notice, the switch and the events; the operator then sets POSTHOG_KEY
# (their own PostHog project) when running the image, or nothing is
# forwarded. See docs/self-hosting.md.
ARG SITE_TELEMETRY=""
# public/_headers and _redirects are Cloudflare's config for the hosted copy; nginx
# carries the same rules in deploy/nginx.conf and would otherwise serve the
# files themselves.
#
# A SITE_TELEMETRY build also writes source maps for crash reports; they are
# never served (see docs/self-hosting.md to upload yours to PostHog).
RUN node node_modules/vite-plus/bin/vp build && rm -f dist/_headers dist/_redirects \
  && find dist -name '*.map' -delete

# --- Runtime stage -----------------------------------------------------------
# nginx-unprivileged runs the master process as a non-root user (uid 101)
# and listens on 8080 instead of 80, so no capabilities/setuid tricks are
# needed to serve on an unprivileged port.
#
# Runs unchanged with a read-only root filesystem as long as /tmp is writable
# (a tmpfs): nginx keeps its pid and temp files there, and so does the
# hosting sponsor file below.
FROM nginxinc/nginx-unprivileged:1.30-alpine

COPY deploy/nginx-main.conf /etc/nginx/nginx.conf
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY deploy/security-headers.conf /etc/nginx/security-headers.conf
# HOSTING_SPONSOR=<id> makes this write /hosting.json at start-up; unset, the
# file is absent. Run by the image's entrypoint, like its own scripts.
COPY --chmod=0755 deploy/docker-entrypoint.d/40-hosting-sponsor.sh /docker-entrypoint.d/
# /ingest for the printer stats: a 204 unless POSTHOG_KEY is set (the script).
COPY --chmod=0755 deploy/docker-entrypoint.d/45-ingest.sh /docker-entrypoint.d/
COPY deploy/ingest.js /etc/nginx/njs/ingest.js
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD wget -qO- http://127.0.0.1:8080/ >/dev/null || exit 1
