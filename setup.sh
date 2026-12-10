#!/bin/bash
# setup.sh: a Raspberry Pi (Raspberry Pi OS Lite, Debian 12 or 13) becomes Nina's kiosk: tty1 logs its user in, labwc
# starts, her panel shows in cog (WPE WebKit), the screensaver dims it after 2 minutes and blacks it after 5, a touch
# or her activity brings it back, and her portrait shows while the Pi starts. Nina herself is nina-core's package
# (nina-live packaging/deb), installed beside it. Run on the Pi as the kiosk's user, with sudo:
#
#   ./setup.sh            (config.env beside it if there is one: see config.env.example)
#
# Run it again at any time: it puts every file again and changes nothing else. A Pi set up with ha-pi-kiosk (Firefox,
# the earlier kiosk) is moved over: its session start, its launcher and helpers are taken away, its settings kept.
set -euo pipefail
A=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
F=$A/files
say() { echo "==> $*"; }
[ "$(id -u)" -ne 0 ] || { echo "run it as the kiosk's user, not root" >&2; exit 1; }

# its settings: config.env here; else the Pi's earlier ones (ha-pi-kiosk's, then its own); else the defaults
DISPLAY_OUTPUT=HDMI-A-1 DISPLAY_ROTATION=normal KIOSK_URL='' IDLE_ENABLED=1 IDLE_DIM_SEC=120 IDLE_OFF_SEC=240
IDLE_DIM_PERCENT=20 SCREEN_WAKE=1
for c in /etc/ha-pi-kiosk/config.env /etc/nina-kiosk/config.env "$A/config.env"; do
	if [ -f "$c" ]; then . "$c"; fi
done
case "$KIOSK_URL" in *8123*|*homeassistant*|*whigham*) KIOSK_URL= ;; esac # Home Assistant's: not hers
U=$(id -un)
H=$HOME

say "packages"
sudo apt-get update -qq
PK=(labwc seatd wlr-randr squeekboard swayidle swaylock cog curl fonts-noto-core plymouth)
if apt-cache show rpd-plym-splash >/dev/null 2>&1; then PK+=(rpd-plym-splash); fi
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends "${PK[@]}" >/dev/null

say "settings: /etc/nina-kiosk/config.env"
sudo mkdir -p /etc/nina-kiosk
sudo tee /etc/nina-kiosk/config.env >/dev/null <<C
# nina-kiosk's settings (setup.sh; read by the launcher, the screensaver and labwc's autostart)
DISPLAY_OUTPUT=$DISPLAY_OUTPUT       # for a rotation (wlr-randr names the outputs)
DISPLAY_ROTATION=$DISPLAY_ROTATION   # normal, 90, 180, 270
KIOSK_URL="$KIOSK_URL"               # her panel when the account has none (nina-core writes ~/.config/nina/panel.url)
IDLE_ENABLED=$IDLE_ENABLED
IDLE_DIM_SEC=$IDLE_DIM_SEC           # dimmed after (a DSI panel; HDMI has no backlight)
IDLE_OFF_SEC=$IDLE_OFF_SEC           # black after
IDLE_DIM_PERCENT=$IDLE_DIM_PERCENT
SCREEN_WAKE=$SCREEN_WAKE             # her activity brings the screen back
C

say "the launcher, the screensaver, the starting page"
sudo install -D -m 755 "$F/nina-kiosk" /usr/local/bin/nina-kiosk
for s in screensaver screen-off screen-on screen-nudge backlight screen-wake; do
	sudo install -D -m 755 "$F/screensaver/$s" "/usr/local/lib/nina-kiosk/$s"
done
sudo install -D -m 644 "$F/starting.html" /usr/local/share/nina-kiosk/starting.html
sudo install -D -m 644 "$F/logo.png" /usr/local/share/nina-kiosk/logo.png
sudo install -m 644 "$F/session/backlight.rules" /etc/udev/rules.d/99-nina-kiosk-backlight.rules
sudo udevadm control --reload-rules && sudo udevadm trigger --subsystem-match=backlight || true

say "the session: $U logged in on tty1, labwc"
for g in video render input seat; do
	if getent group $g >/dev/null; then sudo usermod -aG $g "$U"; fi
done
sudo systemctl enable --now seatd >/dev/null 2>&1 || true
install -D -m 644 "$F/labwc/rc.xml" "$H/.config/labwc/rc.xml"
install -D -m 644 "$F/labwc/environment" "$H/.config/labwc/environment"
install -D -m 755 "$F/labwc/autostart" "$H/.config/labwc/autostart"
sudo mkdir -p /etc/systemd/system/getty@tty1.service.d
sed "s/@USER@/$U/" "$F/session/autologin.conf" | sudo tee /etc/systemd/system/getty@tty1.service.d/autologin.conf >/dev/null
sudo install -m 644 "$F/session/profile.sh" /etc/profile.d/00-nina-kiosk.sh
touch "$H/.hushlogin"

say "the earlier kiosk (ha-pi-kiosk), if any: taken away"
sudo rm -f /etc/profile.d/00-ha-pi-kiosk.sh /etc/udev/rules.d/99-ha-pi-kiosk-backlight.rules \
	/usr/local/bin/firefox-kiosk.sh /usr/local/bin/nina-kiosk.sh /usr/local/bin/display-idle.sh /usr/local/bin/backlight-control.sh \
	/etc/systemd/system/ha-kiosk-session.service
sudo rm -rf /usr/local/lib/ha-pi-kiosk
if [ -f "$H/.bash_profile" ] && grep -q '^# >>> ha-pi-kiosk >>>' "$H/.bash_profile"; then
	sed -i '/^# >>> ha-pi-kiosk >>>$/,/^# <<< ha-pi-kiosk <<<$/d' "$H/.bash_profile"
fi
rm -f "$H/.config/labwc/autostart.firefox"

say "the splash: her portrait while it starts"
T=/usr/share/plymouth/themes/nina-kiosk
sudo install -D -m 644 "$F/plymouth/nina-kiosk.plymouth" "$T/nina-kiosk.plymouth"
sudo install -D -m 644 "$F/plymouth/nina-kiosk.script" "$T/nina-kiosk.script"
sudo install -D -m 644 "$F/logo.png" "$T/logo.png"
sudo install -D -m 644 "$F/plymouth/retain-splash.conf" /etc/systemd/system/plymouth-quit.service.d/retain-splash.conf
for c in /boot/firmware/cmdline.txt /boot/cmdline.txt; do
	[ -f "$c" ] || continue
	line=$(tr -d '\n' <"$c")
	for t in quiet splash plymouth.ignore-serial-consoles logo.nologo vt.global_cursor_default=0; do
		case " $line " in *" $t "*) ;; *) line="$line $t" ;; esac
	done
	echo "$line" | sudo tee "$c" >/dev/null
	break
done
for c in /boot/firmware/config.txt /boot/config.txt; do
	[ -f "$c" ] || continue
	grep -q '^disable_splash=1' "$c" || echo 'disable_splash=1' | sudo tee -a "$c" >/dev/null # no rainbow
	break
done
sudo systemctl daemon-reload
if [ "$(sudo plymouth-set-default-theme 2>/dev/null)" != nina-kiosk ]; then
	say "the splash's theme into the initramfs (a few minutes)"
	sudo plymouth-set-default-theme --rebuild-initrd nina-kiosk
fi

cat <<D
==> done. Her screen from the next boot (or now: pkill labwc on tty1, it logs in again).
    Nina herself: nina-core's package (nina-live packaging/deb); her Google sign-in: once, in a browser at her
    panel's address. Settings: /etc/nina-kiosk/config.env.
D
