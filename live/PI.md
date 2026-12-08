# A Nina Raspberry Pi: its parts, each installed on its own

As pero runs since 2026-12-04 (a Pi 4 behind a 7" HDMI screen): Nina's persona in Docker, the kiosk that shows her
screen, her music's player (MPD), and, where there is one, the radar. No Home Assistant. Nothing is built on the Pi: Nina comes as a released
image, her plugins and the radar as released binaries.

| Part | What | Installed by | Updated by |
|---|---|---|---|
| Nina | her persona (voice, rules, memory, panel on :8770) and her plugins | `docker compose` with `live/nina-compose.yaml` | `~/nina-update.sh` |
| Kiosk | Firefox on her screen, the screen's idle (dim, then a black swaylock) | `ha-ui/kiosk/ha-pi-kiosk/setup.sh` | that again |
| Music | MPD, the player her radio plays on (127.0.0.1:6600) | `live/mpd-install.sh` | apt, and that again |
| Radar | an LD2410C on the UART: the screen's lock lifted when someone comes | `radar-install.sh` (fsttm-live release) | that again |

## 1. Nina (Docker)

The image is `ghcr.io/nina-ai-dev/nina` (linux/amd64 and linux/arm64), a release of nina-live (`v*` tags). Her data
is the host's `~/nina-data`: her memory, keys, settings, her plugins and their sign-ins.

```sh
curl -fsSL https://get.docker.com | sh && sudo usermod -aG docker $USER   # then log in again
mkdir -p ~/nina-data/keys && chmod 700 ~/nina-data ~/nina-data/keys
cp live/nina-compose.yaml ~/nina-compose.yaml && cp live/nina-update.sh ~/nina-update.sh
~/nina-update.sh                     # pulls the image and starts her
```

Then her settings: open `http://<pi>:8770/nina/setup.html` (her Gemini key), and on her Settings page her plugins
(google-services, communication, tuya) from her marketplace. Her sound on the Pi itself: the compose file mounts the
host's PipeWire socket; `~/nina-data/dialogue.yaml` names the source and sink (pero's: `pulse:nina_ec_source`,
`pulse:nina_ec_sink`, PipeWire's echo canceller, `live/pipewire`). Her config is `~/nina-data/nina.yaml` (pero's is the
image's with `services.weather`, `radar: false` and her plugins' processes).

Update: `~/nina-update.sh` (the latest release, her plugins updated, restarted only when something changed);
`~/nina-update.sh 0.5.0` pins a release; `--check` says what would change. Her plugins are updated by the new image's
own `nina-plugin` before her one restart, and the update fails, naming them, when a plugin with a process or a module
does not come up (a plugin newer than her image: pin a release that loads it).

## 2. The kiosk

`ha-ui/kiosk/ha-pi-kiosk` (from wiggs555/ha-pi-kiosk): labwc, Firefox on her screen, the boot splash, the screen's
idle. Its README says how; in `/etc/ha-pi-kiosk/config.env`:

```sh
KIOSK_URL="http://localhost:8770/nina/shell.html"   # her own screen, from her panel
IDLE_ENABLED=1  IDLE_DIM_SEC=120  IDLE_OFF_SEC=300   # after 5 min without a touch: a black swaylock
```

`live/screen-wake.sh` (unit `nina-screen-wake`) lights the screen when she wakes or speaks. An HDMI screen: no power-off
(it reconnects, a click in its speakers, and comes back on); swaylock is unlocked with SIGUSR1, never killed while it
holds the lock (that leaves the session locked and black: then `sudo systemctl restart getty@tty1`).

Her plain address: `http://<pi>/` (port 80) redirects to `http://<pi>:8770/nina/shell.html`, and any other path to
the same path on :8770 (a redirect, not a proxy: her events and microphone go to :8770 directly):

```sh
sudo install -m 755 live/http-redirect.py /usr/local/bin/nina-http-redirect
sudo install -m 644 live/systemd/nina-http-redirect.service /etc/systemd/system/
sudo systemctl enable --now nina-http-redirect     # runs as nina, with only the right to bind port 80
```

## 3. Her music (MPD)

Her music domain (her rules: "play some jazz", "stop"; the radio paused while the person and she talk) plays on the host's MPD, a
user service; no Home Assistant between. Without it she has no player, and a music request goes nowhere.

```sh
curl -fsSL https://raw.githubusercontent.com/nina-ai-dev/nina-ha-integration/main/live/mpd-install.sh | bash
```

It installs `mpd` and `mpc`, puts `live/mpd.conf` in `~/.config/mpd/` (its output PulseAudio's default sink, its
mixer the stream's volume so a change is heard at once; paused and resumed for her hush), and starts `mpd` for the user (linger on). In
`~/nina-data/nina.yaml`: `music: {mpd: 127.0.0.1:6600, curve: pulse, ...}`. `mpc status` says what plays.

## 4. The radar (if the machine has one)

An HLK-LD2410C on the Pi's UART (`/dev/serial0`, 256000 baud). Its release is fsttm-live's `radar-v*` tags:

```sh
curl -fsSL https://github.com/nina-ai-dev/fsttm-live/releases/latest/download/radar-install.sh | bash
```

The UART must be free: `enable_uart=1` in `/boot/firmware/config.txt`, no `console=serial0,…` in `cmdline.txt` (a
reboot after), the user in `dialout`. The install puts `~/bin/radar` and the user unit `nina-radar`; its flags
(`~/bin/radar -h`) are pero's by default, measured with the radar half behind the screen and plastic in front:
`-still-min 60 -near-cm 40` (its mount's clutter: a steady "moving" target at 30 cm, a fan; a person reads as still
energy 60 to 100), `-anywhere` (its distances there are its mount's), `-off 0` (it never darkens the screen; the
kiosk's idle does), `-hass none`. Elsewhere, measure first: stop `nina-radar` and read its frames for a minute, in
and out of the room (fsttm-live `cmd/radar`), then set `-still-min` and `-near-cm` between the two.

The radar only lifts the screen's lock; Nina is woken by her wake word. To post presence to her too (her voice's loudness
by distance, her `presence.engage`): `-nina http://127.0.0.1:8770` and `radar:` on in her config.

## Temperature

A Pi 4 behind a screen needs its fan: with it, 48–50 °C with Nina running; without it, 72–77 °C. `nina-thermal`
(`live/thermal-guard.sh`, every minute) stops her container (and Home Assistant's, or her service where she is not in Docker) at the stop temperature set on her Settings (the host plugin's card; else `THERMAL_LIMIT`, else 85; was 75
by default; pero sets 80 in a drop-in), once, logged in `~/.local/state/nina/thermal.log`; she stays stopped until
`docker start nina` (or the next boot).
