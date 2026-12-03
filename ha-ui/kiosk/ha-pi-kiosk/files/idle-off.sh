#!/bin/bash
# The screen dark: Nina's kiosk page goes black (her panel's ui action, "dark": shell.html's black cover, on this
# machine's own browser only). Not the outputs' power: this HDMI screen reconnects when its signal stops and the
# compositor lights it again; no swaylock (it does not hold under labwc here); no DDC (the screen does not answer)
# (pero, 2026-12-03). The radar (nina-radar) runs this after a minute with nobody in front of the screen.
set -uo pipefail
curl -s -m 3 -o /dev/null -X POST -H 'Content-Type: application/json' -d '{"action":"ui","arg":"dark"}' "${PANEL:-http://127.0.0.1:8770}/api/do"
true
