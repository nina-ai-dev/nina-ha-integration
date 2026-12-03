#!/bin/bash
# The screen on again: every output's power on (wlopm). The radar runs it when someone is within reach; her
# activity (screen-wake.sh: her wake word, a turn) too.
set -uo pipefail
for o in $(wlopm 2>/dev/null | awk '{print $1}'); do wlopm --on "$o"; done
pkill -x swaylock 2>/dev/null || true   # an overlay from the older idle, if one is up
true
