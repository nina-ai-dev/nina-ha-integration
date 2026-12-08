#!/usr/bin/env bash
# plugins.sh: her plugins on this machine, each its own process (the user, 2026-12-04: "Home Assistant, its plugin and
# Nina are three separate parts; only the integration brings them together"; "decouple Google and communication").
# Nina's binary links none of them: each is installed in her plugin store from her marketplace, and she starts it and
# reaches it over its MCP. This script is the integration's part: each installed (or updated) and given this
# machine's settings; then restart her.
#
#   live/plugins.sh                    Home Assistant's (live/ha-plugin.sh), Google's, the communication plugin, Tuya's,
#                                      the host's, Prana's
#   NINA_PLUGIN_STORE=… NINA_PLUGIN_CONFIG=… NINA_PLUGIN_DATA_ROOT=…   another Nina's (a test's)
#
#   google-services   Calendar, Tasks and Gmail through Google's own Workspace MCP servers; YouTube on her screen
#                     (its API key) and the Photos picker. Its sign-in is the file nina-google-auth wrote (GOOGLE_TOKEN,
#                     default ~/.config/nina/google-token.json), copied into its data folder (0600). Its settings, where
#                     none are set yet: youtube_key from YOUTUBE_KEY_FILE (default ~/.config/nina/youtube.key), her
#                     playlists from PLAYLISTS ("Name=ID, …").
#   household         Nina on house premises (rules, text and data, no process): the house's charter, its map and the
#                     home interface Home Assistant provides (s-b951545e, 2026-12-05). The config's role: picks which
#                     installed premises binds her (house here; an office machine binds Office Worker): the user's choice.
#   tuya              the person's Tuya sensors (Smart Life): its account is linked from its own card on her Settings
#                     (a user code and a QR code), nothing written here.
#   host              this machine: how warm it is against a limit (its supervision a setting, off by default: a Pi
#                     turns it on), and whether the owner's paired phone is near; its settings on her Settings' card.
#   prana             the Prana ventilation units on the local Wi-Fi (their own API, no account), each in its room.
#   communication     her WhatsApp: its process keeps the linked device's session in its data folder
#                     (plugins-data/communication/whatsapp.db). The session her binary kept (WA_STORE, default
#                     ~/.local/share/nina/whatsapp.db) is moved there once, with SQLite's own backup, so nothing is
#                     linked again; stop her first (update.sh restarts her after).
set -euo pipefail
cd "$(dirname "$0")/.."
bash live/ha-plugin.sh
NP=(bin/nina-plugin ${NINA_PLUGIN_STORE:+-root "$NINA_PLUGIN_STORE"})   # built by ha-plugin.sh
for p in household google-services communication tuya host prana; do
  if "${NP[@]}" list | grep -q "^$p "; then "${NP[@]}" update "$p"; else "${NP[@]}" install "$p@nina-plugins"; fi
  "${NP[@]}" list | grep "^$p "
done
DATA=${NINA_PLUGIN_DATA_ROOT:-$HOME/.local/share/nina/plugins-data}   # beside her log (nina.yaml log:)
GOOGLE_TOKEN=${GOOGLE_TOKEN:-$HOME/.config/nina/google-token.json}
mkdir -p "$DATA/google-services" && chmod 700 "$DATA" "$DATA/google-services"
if [ -s "$GOOGLE_TOKEN" ]; then
  install -m 600 "$GOOGLE_TOKEN" "$DATA/google-services/google-token.json"
  echo "google-services: the sign-in copied into $DATA/google-services"
else
  echo "google-services: no Google sign-in yet ($GOOGLE_TOKEN): run nina-google-auth, then this again" >&2
fi
G=${NINA_PLUGIN_CONFIG:-$HOME/.config/nina/plugins}/google-services   # its settings (her Settings' card)
mkdir -p "$G" && chmod 700 "$G"
YOUTUBE_KEY_FILE=${YOUTUBE_KEY_FILE:-$HOME/.config/nina/youtube.key}
if [ ! -s "$G/youtube_key" ] && [ -s "$YOUTUBE_KEY_FILE" ]; then
  install -m 600 "$YOUTUBE_KEY_FILE" "$G/youtube_key" && echo "google-services: the YouTube key in its settings"
fi
if [ ! -e "$G/config.yaml" ] && [ -n "${PLAYLISTS:-}" ]; then
  (umask 077; printf 'playlists: "%s"\n' "$PLAYLISTS" > "$G/config.yaml") && echo "google-services: her playlists in its settings"
fi
WA_STORE=${WA_STORE:-${NINA_PLUGIN_DATA_ROOT:+none}}   # a test's Nina (its own data root) never takes this machine's session
WA_STORE=${WA_STORE:-$HOME/.local/share/nina/whatsapp.db}
mkdir -p "$DATA/communication" && chmod 700 "$DATA/communication"
if [ ! -s "$DATA/communication/whatsapp.db" ] && [ -s "$WA_STORE" ]; then
  for s in nina acasa-nina; do   # the session is open in her while she runs: she stops for the move (update.sh starts her)
    systemctl --user is-active -q "$s" 2>/dev/null && { echo "communication: $s stopped for the session's move"; systemctl --user stop "$s"; }
  done
  if command -v sqlite3 >/dev/null; then sqlite3 "$WA_STORE" ".backup '$DATA/communication/whatsapp.db'"; else cp "$WA_STORE" "$DATA/communication/whatsapp.db"; fi
  chmod 600 "$DATA/communication/whatsapp.db"
  mv "$WA_STORE" "$WA_STORE.moved-to-plugin"; rm -f "$WA_STORE-wal" "$WA_STORE-shm"
  echo "communication: her WhatsApp session moved into $DATA/communication (the old one kept as $WA_STORE.moved-to-plugin)"
fi
echo "Restart her: systemctl --user restart acasa-nina"
