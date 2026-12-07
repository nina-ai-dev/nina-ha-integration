#!/usr/bin/env bash
# nina-update.sh: bring this Nina (her persona in Docker) up to her latest release. Nothing is built here: the image
# comes from ghcr.io/nina-ai-dev/nina (amd64 and arm64), her plugins from her marketplace (each with its release's
# binary). Her data stays in ~/nina-data (her memory, keys, settings, plugins and their sign-ins).
#
#   ~/nina-update.sh              the latest release, her plugins updated, restarted only if something changed
#   ~/nina-update.sh 0.5.0        that release (a tag without its v), and kept at it until another is named
#   ~/nina-update.sh --check      say what would change, change nothing
#   ~/nina-update.sh --no-plugins the image only
#
# Her plugins are updated BEFORE she (re)starts, by the new image's own nina-plugin (a one-off container on her data):
# one restart loads the image and the plugins together, and a plugin is fetched by a nina-plugin that knows its form
# (pero, 2026-12-07: 0.5.5's nina-plugin took WASM-only plugins it cannot load, and her plugins were updated after her
# start, so she ran the old ones). After the start, each plugin with a process or a module must say "ready" (or its
# tools) in her log: one that does not is named, and the script fails.
#
# The compose file is ~/nina-compose.yaml (NINA_IMAGE in ~/.config/nina/update.env picks the image). The host's own
# parts (the radar, the kiosk's screen scripts) are not in the image: they change rarely and are updated by hand.
set -euo pipefail
COMPOSE=${NINA_COMPOSE:-$HOME/nina-compose.yaml}
ENVF=$HOME/.config/nina/update.env
REPO=ghcr.io/nina-ai-dev/nina
PANEL=http://127.0.0.1:8770
CHECK=0 PLUGINS=1 TAG=
for a in "$@"; do
  case "$a" in
    --check) CHECK=1 ;;
    --no-plugins) PLUGINS=0 ;;
    -h|--help) sed -n '2,13p' "$0"; exit 0 ;;
    v[0-9]*|[0-9]*) TAG=${a#v} ;;
    *) echo "nina-update.sh: unknown argument $a" >&2; exit 2 ;;
  esac
done
mkdir -p "$(dirname "$ENVF")"
[ -f "$ENVF" ] || echo "NINA_IMAGE=$REPO:latest" > "$ENVF"
[ -n "$TAG" ] && [ "$CHECK" = 0 ] && sed -i "s|^NINA_IMAGE=.*|NINA_IMAGE=$REPO:$TAG|" "$ENVF"
IMAGE=$( [ -n "$TAG" ] && echo "$REPO:$TAG" || sed -n 's/^NINA_IMAGE=//p' "$ENVF")
export NINA_IMAGE=$IMAGE
dc() { docker compose -f "$COMPOSE" "$@"; }
say() { printf '== %s\n' "$*"; }

running=$(docker inspect -f '{{.Image}}' nina 2>/dev/null || echo none)
say "the image: $IMAGE"
docker pull -q "$IMAGE" >/dev/null
pulled=$(docker image inspect -f '{{.Id}}' "$IMAGE")
version=$(docker run --rm --entrypoint cat "$IMAGE" /opt/nina/VERSIONS 2>/dev/null | head -3 | tr '\n' ' ')
if [ "$running" = "$pulled" ]; then echo "   up to date ($version)"; else echo "   new: $version"; fi

# her plugin store, by the pulled image's nina-plugin (a one-off container on ~/nina-data; Nina keeps running meanwhile)
np() { dc run --rm --no-deps -T --entrypoint nina-plugin nina "$@"; }

if [ "$CHECK" = 1 ]; then
  [ "$PLUGINS" = 1 ] && np list -a 2>/dev/null | sed 's/^/   /' || true
  exit 0
fi

changed=0
[ "$running" != "$pulled" ] && changed=1
if [ "$PLUGINS" = 1 ]; then
  say "her plugins"
  before=$(np list 2>/dev/null || true)
  np update 2>&1 | sed 's/^/   /' || echo "   (the marketplace not reached: her plugins as they were)"
  after=$(np list 2>/dev/null || true)
  echo "$after" | sed 's/^/   /'
  [ "$before" != "$after" ] && changed=1
fi

if [ "$changed" = 1 ]; then
  say "Nina restarted (her image and plugins together)"
  dc up -d --force-recreate nina 2>&1 | tail -1
else
  dc up -d nina >/dev/null 2>&1   # running, whatever stopped her
fi
for _ in $(seq 1 60); do curl -fs -m 2 -o /dev/null "$PANEL/api/state" && break; sleep 1; done

say "her panel"
if curl -fsS -m 5 -o /dev/null "$PANEL/api/state"; then echo "   answers at $PANEL"; else echo "   NOT answering: docker logs nina" >&2; exit 1; fi

# each installed plugin with a process or a module (not a persona, not a card only) must come up: "ready", its tools,
# or "(not started)" with its reason; silence is a failure too (an image too old for its form says nothing)
say "her plugins running"
STORE=$HOME/nina-data/.local/share/nina/plugins
expected=()
for f in "$STORE"/cache/*/*/plugin.yaml; do
  [ -f "$f" ] || continue
  n=$(basename "$(dirname "$f")")
  case "$n" in *@*) continue ;; esac                                   # a kept previous version
  grep -q "\"name\": \"$n\"" "$STORE/installed_plugins.json" 2>/dev/null || continue
  if grep -qE '^(process|module):' "$f"; then expected+=("$n"); fi
done
since=$(docker inspect -f '{{.State.StartedAt}}' nina)
pending=("${expected[@]}")
for _ in $(seq 1 45); do
  logs=$(docker logs --since "$since" nina 2>&1)
  left=()
  for n in "${pending[@]}"; do
    echo "$logs" | grep -qE "plugin $n: (ready|[0-9]+ tools for her tasks|.*\(not started\))" || left+=("$n")
  done
  pending=("${left[@]}")
  [ "${#pending[@]}" = 0 ] && break
  sleep 2
done
failed=0
for n in "${expected[@]}"; do
  line=$(echo "$logs" | grep -E "plugin $n: (ready|[0-9]+ tools for her tasks|.*\(not started\))" | tail -1 | sed 's/^.*plugin /plugin /' || true)
  case "$line" in
    "") echo "   plugin $n: NOT LOADED (no word from it in 90 s: an image older than the plugin? docker logs nina)" >&2; failed=1 ;;
    *"(not started)"*) echo "   $line" >&2; failed=1 ;;
    *) echo "   $line" ;;
  esac
done
docker image prune -f --filter "label!=keep" >/dev/null 2>&1 || true   # the images no container uses
[ "$failed" = 0 ] || { echo "== some of her plugins are not running (above)" >&2; exit 1; }
