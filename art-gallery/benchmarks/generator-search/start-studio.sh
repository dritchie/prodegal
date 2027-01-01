#!/bin/bash
set -eu
cd "$(dirname "$0")"
root=$(cd ../../dist/atelier/runs && pwd)
[[ ! -f "$root/STOP" ]] || exit 2
label=com.prodegal.atelier
if launchctl list "$label" >/dev/null 2>&1; then exit 0; fi
launchctl submit -l "$label" -o "$root/studio.log" -e "$root/studio-error.log" -- /usr/bin/env "PATH=$(dirname "$(command -v codex)"):$(dirname "$(command -v node)"):/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin" "$(command -v python3)" "$PWD/continuous.py"
