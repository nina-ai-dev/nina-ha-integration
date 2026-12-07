#!/usr/bin/env bash
# thermal-guard.sh: a Nina Pi's last line against heat (the user, 2026-11-26: "if it's high, stop Nina
# and Home Assistant"). Run each minute by nina-thermal.timer: at LIMIT °C or more (the Pi 4 throttles
# at 80) it stops Nina (her service, or her container `nina`) and Home Assistant's container, and says so in the
# journal and in ~/.local/state/nina/thermal.log; they stay stopped until the person starts them again (a container
# with restart: always comes back at the next boot).
set -u
LIMIT=${THERMAL_LIMIT:-75}
t=$(( $(cat /sys/class/thermal/thermal_zone0/temp) / 1000 ))
[ "$t" -lt "$LIMIT" ] && exit 0
# what runs here: Nina as a service (a desktop, an older Pi) or in her container (a Pi with the Docker persona, PI.md),
# Home Assistant in its container; only what runs is stopped, and logged once (not each minute while it stays hot)
dk() { docker "$@" 2>/dev/null || sudo -n docker "$@" 2>/dev/null; }
running=()
for u in nina.service nina-ha-mcp.service; do systemctl --user is-active -q "$u" 2>/dev/null && running+=("$u"); done
for c in nina homeassistant; do [ "$(dk inspect -f '{{.State.Running}}' "$c")" = true ] && running+=("$c"); done
[ "${#running[@]}" = 0 ] && exit 0
mkdir -p ~/.local/state/nina
msg="$(date '+%F %T') ${t} °C (limit ${LIMIT}): stopping ${running[*]}"
echo "$msg" | tee -a ~/.local/state/nina/thermal.log
again=()
for r in "${running[@]}"; do
  case "$r" in
    *.service) systemctl --user stop "$r"; again+=("systemctl --user start $r") ;;
    *) dk stop "$r" >/dev/null; again+=("docker start $r") ;;
  esac
done
( IFS=';'; echo "stopped: start again with  ${again[*]}" )
