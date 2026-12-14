#!/usr/bin/env bash
# Smoke test for the container image: starts it the way the hosted copy runs
# it (read-only root, tmpfs /tmp, no capabilities, HOSTING_SPONSOR set) and
# the way a self-hoster does (nothing set), then checks what the browser
# relies on: the pages, redirects, the 404 page, cache headers, the service
# worker, /hosting.json and /ingest.
#
#   scripts/container-smoke.sh <image>      e.g. label-designer:local
set -euo pipefail

IMAGE="${1:?usage: $0 <image>}"
HOSTED=nobs-smoke-hosted-$$
PLAIN=nobs-smoke-plain-$$
FAILED=0

cleanup() { docker rm -f "$HOSTED" "$PLAIN" >/dev/null 2>&1 || true; }
trap cleanup EXIT

docker run -d --name "$HOSTED" -p 127.0.0.1::8080 \
  --read-only --tmpfs /tmp --cap-drop ALL --security-opt no-new-privileges:true \
  -e HOSTING_SPONSOR=ferrix "$IMAGE" >/dev/null
docker run -d --name "$PLAIN" -p 127.0.0.1::8080 "$IMAGE" >/dev/null

url() { echo "http://$(docker port "$1" 8080/tcp | head -n1)"; }

# Wait for both to answer.
for name in "$HOSTED" "$PLAIN"; do
  for _ in $(seq 1 50); do
    curl -fsS -o /dev/null "$(url "$name")/" && break
    sleep 0.2
  done
done

fail() { echo "FAIL: $*" >&2; FAILED=1; }

# expect <container> <path> <status> [header-regex...]
expect() {
  local name=$1 path=$2 status=$3
  shift 3
  local headers
  headers=$(curl -sS -o /dev/null -D - "$(url "$name")$path" | tr -d '\r')
  grep -q "^HTTP/[0-9.]* $status" <<<"$headers" || fail "$name $path: expected $status, got $(head -n1 <<<"$headers")"
  local pattern
  for pattern in "$@"; do
    grep -qi -- "$pattern" <<<"$headers" || fail "$name $path: no header matching '$pattern'"
  done
}

CSP="^content-security-policy: default-src 'self'"
for name in "$HOSTED" "$PLAIN"; do
  expect "$name" / 200 "$CSP" "^x-frame-options: DENY" "^cache-control: no-cache"
  expect "$name" /app 200 "$CSP" "^content-type: text/html" "^cache-control: no-cache"
  expect "$name" /some/deep/route 404 "$CSP" "^content-type: text/html" "^cache-control: no-cache"
  expect "$name" /why 301 "^location: /$"
  expect "$name" /app.html 301 "^location: /app$"
  expect "$name" /404 200 "^cache-control: no-cache"
  # The landing page's translations (one per language in src/i18n/locales.ts).
  for lang in de fr es it nl pt-br ja zh-hans; do
    expect "$name" "/$lang/" 200 "$CSP" "^content-type: text/html" "^cache-control: no-cache"
  done
  expect "$name" /de 301 "^location: /de/$"
  expect "$name" /pt-br/index.html 301 "^location: /pt-br/$"
  curl -fsS "$(url "$name")/ja/" | grep -q '<html lang="ja"' || fail "$name /ja/ is not the Japanese page"
  expect "$name" /skip-to-app.js 200 "^cache-control: no-cache"
  expect "$name" /robots.txt 200
  expect "$name" /sw.js 200 "^cache-control: no-cache" "^content-type: application/javascript"
  expect "$name" /manifest.webmanifest 200 "^content-type: application/manifest+json"
  asset=$(curl -fsS "$(url "$name")/" | grep -o '/assets/[^"]*\.js' | head -n1)
  expect "$name" "$asset" 200 "^cache-control: public, max-age=31536000, immutable" "$CSP"
done

# /ingest (the printer stats): with no POSTHOG_KEY, a bare 204 that forwards
# nothing (deploy/docker-entrypoint.d/45-ingest.sh).
for name in "$HOSTED" "$PLAIN"; do
  status=$(curl -sS -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: application/json' \
    --data '{"event":"print_result","session":"0123456789abcdef","properties":{}}' "$(url "$name")/ingest")
  [ "$status" = 204 ] || fail "$name POST /ingest: expected 204, got $status"
done
# The published image is built without SITE_TELEMETRY: its app never calls /ingest.
if curl -fsS "$(url "$PLAIN")/app" | grep -o '/assets/[^"]*\.js' | while read -r js; do
  curl -fsS "$(url "$PLAIN")$js"
done | grep -q '/ingest'; then
  fail "the image's app sends printer stats; it must be built without SITE_TELEMETRY"
fi

expect "$HOSTED" /hosting.json 200 "^content-type: application/json" "^cache-control: no-store"
body=$(curl -fsS "$(url "$HOSTED")/hosting.json")
[ "$body" = '{"sponsor":"ferrix"}' ] || fail "hosting.json body: $body"
expect "$PLAIN" /hosting.json 404 "^cache-control: no-store"

if [ "$FAILED" -ne 0 ]; then
  docker logs "$HOSTED" >&2 || true
  exit 1
fi
echo "container smoke test passed"
