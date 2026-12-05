#!/usr/bin/env bash
# ha-plugin.sh: Home Assistant's plugin for this machine's Nina (the user, 2026-12-04: "Home Assistant, its plugin and
# Nina are three separate parts; only the integration brings them together"). The plugin (nina-ha-plugin) is installed
# in her plugin store from her marketplace and runs as its own process, which she starts before her and asks over its
# MCP; Home Assistant runs on its own (Docker); Nina knows nothing of Home Assistant. This script is the integration's
# part: the plugin installed (or updated) and its settings for this machine written, the token kept.
#
#   live/ha-plugin.sh                      Home Assistant at 127.0.0.1:8123, the token ~/.config/fsttm/hass.token
#   HA_URL=… HA_TOKEN_FILE=… GLOW_SCRIPT=… PERSONA_SENSOR=… CONFIG_MCP=… live/ha-plugin.sh
#   NINA_PLUGIN_STORE=… NINA_PLUGIN_CONFIG=…     another Nina's store and settings (a test's)
#
# Its settings (her Settings' card shows and changes them): url, token; glow_script (a script lighting her glow; none here),
# persona_sensor (her mood on Home Assistant's dashboards), config_mcp (ha-mcp, for her tasks' tools). Then restart her.
set -euo pipefail
cd "$(dirname "$0")/.."
HA_URL=${HA_URL:-http://127.0.0.1:8123}
HA_TOKEN_FILE=${HA_TOKEN_FILE:-$HOME/.config/fsttm/hass.token}
GLOW_SCRIPT=${GLOW_SCRIPT-}   # none: no Alexa (the user, 2026-12-04); a machine with a glow light names its script
PERSONA_SENSOR=${PERSONA_SENSOR-sensor.nina_persona}
CONFIG_MCP=${CONFIG_MCP-http://127.0.0.1:8086/mcp}
# her plugin store's tool from the nina-live checkout bin/nina is built from (live/build.sh), so the two agree on what
# a plugin is (2026-12-05: the pinned one predated plugins as WASM modules and fetched no module); else as acasa pins it
R=${REPO_ROOT:-$(cd .. && pwd)}
if [ -f "$R/nina-live/go.mod" ]; then
  (cd "$R/nina-live" && GOWORK=off CGO_ENABLED=0 GOFLAGS=-mod=mod go build -o "$OLDPWD/bin/nina-plugin" ./cmd/nina-plugin)
else
  GOWORK=off CGO_ENABLED=0 go build -o bin/nina-plugin github.com/nina-ai-dev/nina-live/cmd/nina-plugin
fi
NP=(bin/nina-plugin ${NINA_PLUGIN_STORE:+-root "$NINA_PLUGIN_STORE"})   # her plugin store (default ~/.local/share/nina/plugins)
"${NP[@]}" marketplace update >/dev/null
if "${NP[@]}" list | grep -q '^home-assistant '; then "${NP[@]}" update home-assistant; else "${NP[@]}" install home-assistant@nina-plugins; fi
"${NP[@]}" list | grep '^home-assistant '
D=${NINA_PLUGIN_CONFIG:-$HOME/.config/nina/plugins}/home-assistant
mkdir -p "$D" && chmod 700 "$D"
if [ ! -s "$D/token" ]; then
  [ -s "$HA_TOKEN_FILE" ] || { echo "no Home Assistant token: make one (its profile, Security) and put it in $HA_TOKEN_FILE, or paste it in her Settings" >&2; exit 1; }
  install -m 600 "$HA_TOKEN_FILE" "$D/token"
fi
umask 077
cat > "$D/config.yaml" <<YAML
url: "$HA_URL"
glow_script: "$GLOW_SCRIPT"
persona_sensor: "$PERSONA_SENSOR"
config_mcp: "$CONFIG_MCP"
YAML
echo "home-assistant's settings: $D (url $HA_URL; the token kept there)"
