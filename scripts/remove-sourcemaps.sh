#!/bin/sh
# Deletes a build's source maps and checks none is left to serve.
#
# A build with SITE_TELEMETRY=1 writes source maps for crash reports
# (vite.config.ts, docs/telemetry.md); CI uploads them to PostHog first. They
# are never served: this runs before every deploy of such a build, and fails
# if a map is still there, if the bundle points at one (a sourceMappingURL
# comment), or if the service worker would precache one.
#
# Usage: scripts/remove-sourcemaps.sh <dist directory>
set -eu

DIST="${1:?usage: $0 <dist directory>}"
[ -d "$DIST" ] || {
  echo "$0: no directory $DIST" >&2
  exit 1
}

find "$DIST" -name '*.map' -type f -delete

status=0
if [ -n "$(find "$DIST" -name '*.map' | head -n 1)" ]; then
  echo "$0: source maps left in $DIST" >&2
  status=1
fi
# The comment that would make a browser fetch a map, at the end of a file.
if grep -rlE --include='*.js' --include='*.mjs' --include='*.css' \
  '^[/][/*][#@] sourceMappingURL=' "$DIST" >&2; then
  echo "$0: these files point at a source map" >&2
  status=1
fi
if [ -f "$DIST/sw.js" ] && grep -q '\.map\\"' "$DIST/sw.js"; then
  echo "$0: sw.js precaches a source map" >&2
  status=1
fi
exit $status
