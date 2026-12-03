#!/bin/bash
# The screen lit again: swaylock asked to unlock (SIGUSR1, its own clean way), once, then waited for. Serialized
# (flock): two wakes at once sent it two signals, and the second killed it mid-unlock, leaving the session locked and
# black (pero, 2026-12-04). The radar (idle-nudge.sh), her activity (screen-wake.sh) and swayidle's resume run it.
set -uo pipefail
exec 9>"${XDG_RUNTIME_DIR:-/tmp}/ha-pi-kiosk-wake.lock"
flock -w 5 9 || exit 0
pgrep -x swaylock >/dev/null || exit 0
pkill -x -USR1 swaylock 2>/dev/null || exit 0
for _ in $(seq 1 30); do pgrep -x swaylock >/dev/null || break; sleep 0.1; done
true
