#!/bin/bash
# The screen dark: a black swaylock over everything, run by swayidle after IDLE_OFF_SEC without a touch (the user,
# 2026-12-03: "dimming with the timer; the radar only to wake"). Behind it Firefox draws nothing (her face stops
# costing the CPU). Not the outputs' power: this HDMI screen reconnects (a click in its speakers) and comes back on.
set -uo pipefail
pgrep -x swaylock >/dev/null && exit 0
swaylock --daemonize --color 000000 || true
true
