#!/bin/sh
# /ingest, the anonymous printer stats and crash reports (docs/telemetry.md),
# for operators who turn them on in their own copy. Off unless both are true:
#
#   - the image was built with SITE_TELEMETRY=1, or the app never sends any;
#   - POSTHOG_KEY is set at run time: the operator's own PostHog project key.
#     POSTHOG_HOST picks the instance (default: PostHog's US cloud).
#
# Without a key, /ingest answers 204 and forwards nothing. With one, nginx's
# JavaScript (deploy/ingest.js) checks each event against the allowlist and
# forwards it with none of the visitor's headers.
#
# Runs from the nginx image's entrypoint at every start, and writes to /tmp
# (included by deploy/nginx.conf), so it works on a read-only root
# filesystem, like 40-hosting-sponsor.sh. INGEST_DIR is for the tests.
set -eu

DIR="${INGEST_DIR:-/tmp/ingest}"
CONF="$DIR/ingest.conf"
KEY="${POSTHOG_KEY:-}"
HOST="${POSTHOG_HOST:-https://us.i.posthog.com}"
HOST="${HOST%/}"

mkdir -p "$DIR"

off() {
  cat >"$CONF" <<'EOF'
location = /ingest {
    include /etc/nginx/security-headers.conf;
    add_header Cache-Control "no-store" always;
    return 204;
}
EOF
}

if [ -z "$KEY" ]; then
  off
  exit 0
fi
# Both go into nginx's config as they are: no quotes, spaces or semicolons.
case "$KEY" in
  *[!A-Za-z0-9_-]*)
    echo "$0: POSTHOG_KEY may only hold letters, digits, _ and -; not forwarding /ingest" >&2
    off
    exit 0
    ;;
esac
if ! printf '%s' "$HOST" | grep -Eq '^https?://[A-Za-z0-9.-]+(:[0-9]{1,5})?$'; then
  echo "$0: POSTHOG_HOST must be http(s)://host[:port]; not forwarding /ingest" >&2
  off
  exit 0
fi

# Looked up when an event is sent rather than at start-up, so nginx starts
# even with no network.
RESOLVERS="${INGEST_RESOLVERS:-$(awk 'BEGIN{ORS=" "} $1=="nameserver" {if ($2 ~ ":") {print "["$2"]"} else {print $2}}' /etc/resolv.conf)}"
RESOLVERS="${RESOLVERS% }"
[ -n "$RESOLVERS" ] || RESOLVERS=127.0.0.11

cat >"$CONF" <<EOF
js_import ingest from /etc/nginx/njs/ingest.js;

location = /ingest {
    include /etc/nginx/security-headers.conf;
    add_header Cache-Control "no-store" always;
    # As big as ALLOWLIST.maxBodyBytes: a body bigger than the buffer goes to
    # a file, which ingest.js can't read.
    client_max_body_size 8k;
    client_body_buffer_size 8k;
    set \$posthog_key "$KEY";
    js_content ingest.ingest;
}

# Reached only from ingest.js. Sends the checked event alone: none of the
# visitor's headers, cookies or address.
location = /_ingest_forward {
    internal;
    resolver $RESOLVERS valid=300s ipv6=off;
    set \$posthog_host "$HOST";
    proxy_pass_request_headers off;
    proxy_set_header Content-Type "application/json";
    proxy_ssl_server_name on;
    proxy_ssl_verify on;
    proxy_ssl_trusted_certificate /etc/ssl/certs/ca-certificates.crt;
    proxy_pass \$posthog_host/batch/;
}
EOF
echo "$0: forwarding /ingest to $HOST"
