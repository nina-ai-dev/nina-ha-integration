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

if [ "$CHECK" = 1 ]; then
  [ "$PLUGINS" = 1 ] && docker exec nina nina-plugin list -a 2>/dev/null | sed 's/^/   /' || true
  exit 0
fi

changed=0
if [ "$running" != "$pulled" ]; then
  say "Nina restarted on the new image"
  dc up -d --force-recreate nina 2>&1 | tail -1
  changed=1
else
  dc up -d nina >/dev/null 2>&1   # running, whatever stopped her
fi
for _ in $(seq 1 60); do curl -fs -m 2 -o /dev/null "$PANEL/api/state" && break; sleep 1; done

if [ "$PLUGINS" = 1 ]; then
  say "her plugins"
  before=$(docker exec nina nina-plugin list 2>/dev/null || true)
  docker exec nina nina-plugin update 2>&1 | sed 's/^/   /' || echo "   (the marketplace not reached: her plugins as they were)"
  after=$(docker exec nina nina-plugin list 2>/dev/null || true)
  echo "$after" | sed 's/^/   /'
  if [ "$before" != "$after" ] && [ "$changed" = 0 ]; then
    say "Nina restarted for her plugins"
    docker restart nina >/dev/null
    for _ in $(seq 1 60); do curl -fs -m 2 -o /dev/null "$PANEL/api/state" && break; sleep 1; done
  fi
fi

say "her panel"
if curl -fsS -m 5 -o /dev/null "$PANEL/api/state"; then echo "   answers at $PANEL"; else echo "   NOT answering: docker logs nina" >&2; exit 1; fi
docker logs --since 2m nina 2>&1 | grep -E "plugin [a-z-]+: ([0-9]+ tools|started)" | sed 's/^.*plugin /   plugin /' | sort -u || true
docker image prune -f --filter "label!=keep" >/dev/null 2>&1 || true   # the images no container uses
