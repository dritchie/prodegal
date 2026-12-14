#!/bin/sh
# A login-session service, independent of terminals and Codex tool sessions.
set -eu
GALLERY_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
SERVICE_LABEL=com.prodegal.local-gallery
PYTHON_BIN=$(command -v python3)
if /bin/launchctl list "$SERVICE_LABEL" >/dev/null 2>&1; then
    printf '%s\n' 'ProDeGal service is already registered: http://localhost:5173/'
else
    /bin/launchctl submit -l "$SERVICE_LABEL" -o /tmp/prodegal-local.log -e /tmp/prodegal-local-error.log -- "$PYTHON_BIN" "$GALLERY_DIR/scripts/serve-local.py"
fi
printf '%s\n' 'Open http://localhost:5173/'
