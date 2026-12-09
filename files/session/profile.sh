# nina-kiosk: on tty1, the kiosk's session (labwc) instead of a shell
if [ -z "${WAYLAND_DISPLAY:-}" ] && [ "$(tty 2>/dev/null)" = /dev/tty1 ] && command -v labwc >/dev/null; then
	exec labwc -C "$HOME/.config/labwc"
fi
