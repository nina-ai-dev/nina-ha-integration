#!/bin/bash
# The screen lit again: the kiosk page's black cover lifted (the radar when someone comes; her activity:
# screen-wake.sh); an output an older idle switched off is switched on, and an older swaylock taken away.
set -uo pipefail
curl -s -m 3 -o /dev/null -X POST -H 'Content-Type: application/json' -d '{"action":"ui","arg":"lit"}' "${PANEL:-http://127.0.0.1:8770}/api/do"
pkill -x swaylock 2>/dev/null || true
for o in $(wlopm 2>/dev/null | awk '$2 == "off" {print $1}'); do wlopm --on "$o"; done
true
