#!/bin/bash
# The screen lit again: swaylock asked to unlock (SIGUSR1, its own clean way: killed otherwise, it leaves the session
# locked and black), then waited for. The radar (idle-nudge.sh), her activity (screen-wake.sh) and swayidle's resume
# run it.
set -uo pipefail
pkill -x -USR1 swaylock 2>/dev/null || exit 0
for _ in $(seq 1 20); do pgrep -x swaylock >/dev/null || break; sleep 0.1; done
true
