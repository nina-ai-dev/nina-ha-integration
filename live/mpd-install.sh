#!/usr/bin/env bash
# mpd-install.sh: her music's player on this machine: MPD (Music Player Daemon) as the user's service, internet radio
# and ~/Music played through PulseAudio/PipeWire on the default output (on pero the echo canceller's sink, so her ears
# hear past it). Nina (her Docker image, nina-live 0.5.1 on) plays on it directly: music: {mpd: 127.0.0.1:6600} in
# ~/nina-data/nina.yaml. Separate from Nina, the kiosk and the radar (live/PI.md).
#
#   curl -fsSL https://raw.githubusercontent.com/nina-ai-dev/nina-ha-integration/main/live/mpd-install.sh | bash
#
# Again to repair: it keeps an existing ~/.config/mpd/mpd.conf unless --conf (then the old one is kept as .bak).
set -euo pipefail
RAW=https://raw.githubusercontent.com/nina-ai-dev/nina-ha-integration/main/live
FORCE=0; [ "${1:-}" = --conf ] && FORCE=1
command -v mpd >/dev/null && command -v mpc >/dev/null && command -v pactl >/dev/null ||
  sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends mpd mpc pulseaudio-utils >/dev/null
sudo systemctl disable --now mpd.service mpd.socket >/dev/null 2>&1 || true   # the system-wide one: not hers
mkdir -p ~/.config/mpd/playlists ~/.local/share/mpd ~/Music
C=~/.config/mpd/mpd.conf
if [ ! -f "$C" ] || [ $FORCE = 1 ]; then
  [ -f "$C" ] && cp "$C" "$C.bak"
  here=$(dirname "$(readlink -f "${BASH_SOURCE[0]:-/dev/null}")" 2>/dev/null || true)
  if [ -f "$here/mpd.conf" ]; then cp "$here/mpd.conf" "$C"; else curl -fsSL -o "$C" "$RAW/mpd.conf"; fi
  echo "mpd.conf at $C"
fi
loginctl enable-linger "$USER" >/dev/null 2>&1 || true                       # it runs without a login
systemctl --user daemon-reload
systemctl --user enable mpd.service >/dev/null 2>&1 || true
systemctl --user restart mpd.service
for _ in 1 2 3 4 5; do mpc -q status >/dev/null 2>&1 && break; sleep 1; done
echo "mpd: $(systemctl --user is-active mpd.service), $(mpc version 2>/dev/null || echo 'not answering on 127.0.0.1:6600')"
echo "output: $(pactl get-default-sink 2>/dev/null || echo '?') (PulseAudio's default sink)"
