# nina-kiosk

Nina's screen on a Raspberry Pi: her panel on a wall or a desk, and nothing else.

A Raspberry Pi OS Lite card becomes a kiosk: the Pi logs its user in on its own, starts a bare Wayland session
(labwc), shows her panel in **cog** (WPE WebKit) and keeps it there. The screensaver dims the screen after 2 minutes
and blacks it after 5; a touch, or her own activity, brings it back. Her portrait shows while the Pi starts.

Nina herself is not here: she is the **nina-core** package
([nina-live](https://github.com/nina-ai-dev/nina-live/tree/main/packaging/deb)), installed beside it in the same
account. The kiosk opens her panel with the account's token (`~/.config/nina/panel.url`, `panel.token`). Her Google
sign-in is done once, in a browser at her panel's address; the kiosk goes on with the keys it left.

| | |
|---|---|
| `setup.sh` | the Pi as a kiosk: packages, tty1's autologin, labwc, the launcher, the screensaver, the splash |
| `files/nina-kiosk` | the launcher: her panel in cog, the starting page while she starts, cog again whenever it ends |
| `files/screensaver/` | swayidle's dim and black (`screensaver`, `screen-off`, `screen-on`, `backlight`); `screen-wake`: her activity brings the screen back; `screen-nudge`: the screen back with the timers counting again (a radar's `-wake-cmd`) |
| `files/labwc/`, `files/session/` | the session: one maximized window, no decorations, no keys that close it; tty1's autologin |
| `files/plymouth/`, `starting.html`, `logo.png` | her portrait while the Pi starts, then while she does |
| `ha-ui/www/nina/` | **her screens** (her panel's own pages: shell, cards, personas), served by nina-core from `/opt/nina/ui`; nina-live's `packaging/tree.sh` and its release take them from here, Nina Pocket's build too (kept at this path until they move) |

## Install

On the Pi, as the user the kiosk runs as (with sudo):

```sh
git clone https://github.com/nina-ai-dev/nina-kiosk && cd nina-kiosk
cp config.env.example config.env   # optional: the screen's output and rotation, the screensaver's times
./setup.sh
sudo apt install ./nina-core_VERSION_arm64.deb   # Nina herself
sudo reboot
```

Run `setup.sh` again after a `git pull`: it puts every file again. A Pi set up with the earlier kiosk
(ha-pi-kiosk, Firefox) is moved over by it.

## Why cog

Her page on a Raspberry Pi 4 (1024x600), each engine alone, 30 s asleep and 30 s awake (2026-12-09):

| | memory | CPU asleep | CPU awake | frames/s awake |
|---|---|---|---|---|
| WPE WebKit (cog) | 486 MB | 11% | 20% | 62 |
| WebKitGTK | 548 MB | 15% | 48% | 60 |
| Chromium | 1162 MB | 26% | 43% | 60 |
| Firefox (the earlier kiosk) | 1528 MB | 14% | 34% | |

CPU in % of one core; memory the processes' resident sum (shared pages counted in each).

## Licence

Apache License 2.0 (LICENSE). Nina's portrait (`files/logo.png`): Claudia by anabology (https://claudia.gallery),
AI-generated, under that character's own terms.

Until 2026-12-09 this repository was nina-ha-integration (Home Assistant's integration, now the
[home assistant plugin](https://github.com/nina-ai-dev/nina-ha-plugin)); that history is at the tag
`ha-integration-last`.
