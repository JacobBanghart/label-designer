#!/bin/sh
# Writes /hosting.json when HOSTING_SPONSOR is set, so the app can thank
# whoever hosts this copy ("Hosting sponsored by ..."). Self-hosters leave it
# unset and the file is absent (404), so nothing is shown.
#
# Runs from the nginx image's entrypoint at every start. The file goes to
# /tmp, which nginx serves it from (deploy/nginx.conf), so this also works
# with a read-only root filesystem: mount a tmpfs on /tmp, which nginx itself
# needs there anyway.
set -eu

DIR=/tmp/hosting
FILE="$DIR/hosting.json"

rm -f "$FILE"
SPONSOR="${HOSTING_SPONSOR:-}"
[ -n "$SPONSOR" ] || exit 0

# A short lowercase id ("ferrix"), never free text: it goes into JSON as is.
case "$SPONSOR" in
  *[!a-z0-9-]* | -*)
    echo "$0: HOSTING_SPONSOR must be lowercase letters, digits and dashes; not writing hosting.json" >&2
    exit 0
    ;;
esac
if [ "${#SPONSOR}" -gt 40 ]; then
  echo "$0: HOSTING_SPONSOR is longer than 40 characters; not writing hosting.json" >&2
  exit 0
fi

mkdir -p "$DIR"
printf '{"sponsor":"%s"}\n' "$SPONSOR" > "$FILE"
echo "$0: serving /hosting.json for sponsor $SPONSOR"
