#!/bin/bash
# Someone is in front of the screen (the radar, nina-radar -nudge-cmd, every 30 s while they stay): the screen lit, and
# swayidle's timer counting from now (restarted: a synthetic key press is no activity to labwc's idle notification).
set -uo pipefail
export XDG_RUNTIME_DIR=${XDG_RUNTIME_DIR:-/run/user/$(id -u)} WAYLAND_DISPLAY=${WAYLAND_DISPLAY:-wayland-0}
/usr/local/lib/ha-pi-kiosk/idle-wake.sh
pkill -x swayidle 2>/dev/null || true
setsid /usr/local/bin/display-idle.sh >/dev/null 2>&1 </dev/null &
true
