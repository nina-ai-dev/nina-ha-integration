#!/usr/bin/env bash
# thermal-guard.sh: a Nina Pi's last line against heat (the user, 2026-11-26: "if it's high, stop Nina
# and Home Assistant"). Run each minute by nina-thermal.timer: at LIMIT °C or more (the Pi 4 throttles
# at 80) it stops Nina (her service, or her container `nina`) and Home Assistant's container, and says so in the
# journal and in ~/.local/state/nina/thermal.log; they stay stopped until the person starts them again (a container
# with restart: always comes back at the next boot).
#
# LIMIT is the stop temperature the person set on her Settings (the host plugin's card, "Stop at"; the maintainer,
# 2026-12-08: the warning is Nina's, the stop the guard's), read from the plugin's settings in her data folder; else
# THERMAL_LIMIT (a drop-in), else 85. The temperature is the warmest sensor averaged over 5 seconds, as the plugin
# reads it: a moment's spike (a PC's core at 100 °C) does not stop her.
set -u
# Supervision is the person's choice (her Settings, "Supervise"; off by default: a PC protects itself): with the host
# plugin's settings present and supervise not true, the guard stops nothing. With no settings (the plugin not
# installed), THERMAL_LIMIT as before.
settings() { # the first of her data folders that has the host plugin's settings
  local f
  for f in ${NINA_DATA:+"$NINA_DATA/plugins-data/host/config"} /home/nina/nina-data/plugins-data/host/config \
    "$HOME/nina-data/plugins-data/host/config" "$HOME/.local/share/nina/plugins-data/host/config"; do
    [ -r "$f" ] && { echo "$f"; return; }
  done
}
cfg=$(settings)
if [ -n "$cfg" ]; then
  grep -q '"supervise":true' "$cfg" || exit 0
  LIMIT=$(grep -o '"stop":[0-9.]*' "$cfg" | head -1 | cut -d: -f2)
fi
LIMIT=${LIMIT:-${THERMAL_LIMIT:-85}}
warmest() { local m=0 z v; for z in /sys/class/thermal/thermal_zone*/temp; do v=$(cat "$z" 2>/dev/null) || continue; [ "${v:-0}" -gt "$m" ] && m=$v; done; echo "$m"; }
sum=0; for i in 1 2 3 4 5; do sum=$(( sum + $(warmest) )); [ "$i" -lt 5 ] && sleep 1; done
t=$(( sum / 5000 ))
awk -v t="$t" -v l="$LIMIT" 'BEGIN { exit !(t < l) }' && exit 0
# what runs here: Nina as a service (a desktop, an older Pi) or in her container (a Pi with the Docker persona, PI.md),
# Home Assistant in its container; only what runs is stopped, and logged once (not each minute while it stays hot)
dk() { docker "$@" 2>/dev/null || sudo -n docker "$@" 2>/dev/null; }
running=()
for u in nina.service nina-ha-mcp.service; do systemctl --user is-active -q "$u" 2>/dev/null && running+=("$u"); done
for c in nina homeassistant; do [ "$(dk inspect -f '{{.State.Running}}' "$c")" = true ] && running+=("$c"); done
[ "${#running[@]}" = 0 ] && exit 0
mkdir -p ~/.local/state/nina
msg="$(date '+%F %T') ${t} °C (stop at ${LIMIT}, from her settings or THERMAL_LIMIT): stopping ${running[*]}"
echo "$msg" | tee -a ~/.local/state/nina/thermal.log
again=()
for r in "${running[@]}"; do
  case "$r" in
    *.service) systemctl --user stop "$r"; again+=("systemctl --user start $r") ;;
    *) dk stop "$r" >/dev/null; again+=("docker start $r") ;;
  esac
done
( IFS=';'; echo "stopped: start again with  ${again[*]}" )
