#!/bin/bash
# The screen dark: every output's power off (wlopm, the compositor's output power: an HDMI screen has no backlight to
# dim; the user, 2026-12-03: "the screen goes dark, and when a human is detected it is on again"). The radar
# (nina-radar) runs it after a minute with nobody in front of the screen.
set -uo pipefail
for o in $(wlopm 2>/dev/null | awk '{print $1}'); do wlopm --off "$o"; done
true
