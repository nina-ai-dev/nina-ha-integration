#!/usr/bin/env bash
# update.sh: bring this Nina machine up to date from GitHub (the deployment: acasa). Every repo is
# public, so a machine pulls without credentials; Go fetches the modules itself.
#
#   ~/repo/acasa/install/update.sh             pull, build the persona, apply the home, restart
#   ~/repo/acasa/install/update.sh --kiosk     also install the kiosk's files and restart its Firefox (a Pi)
#   ~/repo/acasa/install/update.sh --no-pull   build and apply what is checked out
#
# The parts, in order:
#   1. acasa itself (fast-forward);
#   2. the persona: nina-live's scripts/persona-build.sh (nina-live, fsttm-live, Metis: pulled and built;
#      it knows nothing of Home Assistant);
#   3. the home: this machine's Home Assistant gets Nina's look and feel (cmd/ha-ui: themes, cards,
#      dashboards; the role in ~/.config/nina/role picks ha-ui/roles/ROLE/dashboards);
#   4. --kiosk: ha-ui/kiosk's files on the Pi (the browser launcher, the starting page, the logo);
#   5. the services enabled here restarted: nina (a Pi), acasa-nina (a desktop), nina-radar.
# A step that fails stops the update before anything is restarted: the running Nina stays as she was.
set -euo pipefail
# One update at a time on a machine: two agents updating at once raced on her plugin store (2026-12-04: one's swap
# left the other's plugin with no files, and she started without Google). The second waits for the first.
if [ -z "${NINA_UPDATE_LOCKED:-}" ] && command -v flock >/dev/null; then
  exec env NINA_UPDATE_LOCKED=1 flock "${XDG_RUNTIME_DIR:-/tmp}/nina-update.lock" "$0" "$@"
fi
R=${REPO_ROOT:-$HOME/repo}
export PATH=/usr/local/go/bin:$PATH   # GOTOOLCHAIN as the machine has it: auto fetches the go.mod release where the installed Go is older (Pascal: 1.22)
# -mod=mod lets a repo's build fetch what its go.mod lacks; in a Go workspace (a go.work over the repos, as
# ~/repo/pascal-main has) go refuses it ("-mod may only be set to readonly or vendor"), so there: readonly
# nina-ai-dev's own modules from GitHub directly (go.sum still checks them): a commit of minutes ago is not yet in Go's
# public proxy and checksum database, and the first build after a pin moved failed there
export GOPRIVATE=${GOPRIVATE:-github.com/nina-ai-dev}
if [ -z "${GOFLAGS:-}" ]; then
  if [ -n "${GOWORK:-}" ] && [ "$GOWORK" != off ] || [ -f "$R/go.work" ]; then export GOFLAGS=-mod=readonly; else export GOFLAGS=-mod=mod; fi
fi
KIOSK=0; PULL=--pull
for a in "$@"; do
  case "$a" in
    --kiosk) KIOSK=1 ;;
    --no-pull) PULL="" ;;
    *) echo "update.sh: unknown argument $a" >&2; exit 2 ;;
  esac
done

if [ -n "$PULL" ]; then
  before=$(git -C "$R/acasa" rev-parse HEAD)
  git -C "$R/acasa" pull -q --ff-only
  after=$(git -C "$R/acasa" rev-parse HEAD)
  printf '%-34s %s%s\n' acasa "${after:0:7}" "$([ "$before" != "$after" ] && echo "  (was ${before:0:7})")"
  git -C "$R/nina-live" pull -q --ff-only   # first: the persona's build script as it is now, not the last one
fi

echo "== the persona"
REPO_ROOT=$R bash "$R/nina-live/scripts/persona-build.sh" $PULL
echo "== the voice detectors (fsttm-live scripts/vad-models.sh: audio.confirm's models, checked by sha256)"
bash "$R/fsttm-live/scripts/vad-models.sh" || echo "the voice detectors did not download: audio.confirm stays off until they do"
echo "== nina (acasa's cmd/nina: the persona, no plugin linked: each is its own process)"
REPO_ROOT=$R bash "$R/acasa/live/build.sh"
echo "== her plugins (each its own process, from her marketplace: Home Assistant's, Google's, communication; live/plugins.sh)"
bash "$R/acasa/live/plugins.sh" || echo "her plugins were not all installed: what is missing waits for live/plugins.sh"

echo "== the look and feel (this machine's Home Assistant)"
if [ -s "$HOME/.config/fsttm/hass.token" ]; then
  (cd "$R/acasa" && go run ./cmd/ha-ui -url http://127.0.0.1:8123 -config "$HOME/homeassistant/config" 2>&1 | grep -E "dashboard|themes|rror" || true)
else
  echo "no Home Assistant token yet (~/.config/fsttm/hass.token): the look and feel waits for it (the nina skill's cred-ha-token guide)"
fi

if [ "$KIOSK" = 1 ]; then
  echo "== the kiosk"
  K=$R/acasa/ha-ui/kiosk
  sudo install -m 755 "$K/firefox-kiosk.sh" /usr/local/bin/firefox-kiosk.sh
  sudo install -m 755 "$K/backlight-control.sh" /usr/local/bin/backlight-control.sh
  sudo install -D -m 644 "$K/starting.html" /usr/local/share/ha-pi-kiosk/starting.html
  sudo install -m 644 "$K/logo.png" /usr/local/share/ha-pi-kiosk/logo.png
  # "Back to Nina" over every page that is not hers (ha-ui/kiosk/back-extension): the kiosk's Firefox has no tab bar
  # and no back button, so a page her setup opens (Google's) had no way back (the maintainer, 2026-12-07). Unsigned:
  # Firefox takes it from the system's extensions folder (not from the profile's), at its next start
  XD='/usr/share/mozilla/extensions/{ec8030f7-c20a-464f-9b0e-13a3a9e97384}'
  (cd "$K/back-extension" && rm -f /tmp/kiosk-back.xpi && python3 -m zipfile -c /tmp/kiosk-back.xpi manifest.json content.js background.js)
  sudo install -D -m 644 /tmp/kiosk-back.xpi "$XD/kiosk-back@nina.local.xpi"
  # the kiosk shows this machine's own Home Assistant (the repo's file names the first Pi's): the
  # address as this machine has it (localhost: its own kiosk user, the nina skill's machine-install guide; the first Pi:
  # homeassistant.local); a new machine: localhost
  KH=$(grep -o 'KIOSK_URL="http://[^:/"]*' /etc/ha-pi-kiosk/config.env 2>/dev/null | sed 's|.*//||'); KH=${KH:-localhost}
  sed "s|homeassistant.local|$KH|g" "$K/config.env" | sudo install -D -m 644 /dev/stdin /etc/ha-pi-kiosk/config.env
  pkill -x firefox || true
fi

echo "== the services"
systemctl --user daemon-reload   # a unit linked from this repo that changed (2026-11-27: bin/nina moved to acasa)
any=0
for s in nina acasa-nina nina-radar; do
  if systemctl --user is-enabled -q "$s" 2>/dev/null; then
    any=1
    systemctl --user restart "$s"
  fi
done
sleep 8
for s in nina acasa-nina nina-radar; do
  systemctl --user is-enabled -q "$s" 2>/dev/null && echo "$s: $(systemctl --user is-active "$s")"
done
[ "$any" = 1 ] || echo "no Nina service enabled here (built, not started: the nina skill's machine-install guide, step 7)"
