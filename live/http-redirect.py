#!/usr/bin/env python3
# http-redirect.py: a Nina Pi's plain address. http://<pi>/ (port 80) sends the browser to her screen,
# http://<pi>:8770/nina/shell.html; any other path to the same path on her panel's port (the user, 2026-12-07: "it's
# a standalone device: http://pero.local/ to Nina's panel"). A redirect, not a proxy: her events (SSE) and her
# microphone (WebSocket) go to :8770 directly. Run by nina-http-redirect.service (port 80: CAP_NET_BIND_SERVICE).
#
#   http-redirect.py [-port 80] [-to 8770] [-home /nina/shell.html]
import argparse, socket
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ap = argparse.ArgumentParser()
ap.add_argument("-port", type=int, default=80)
ap.add_argument("-to", type=int, default=8770)
ap.add_argument("-home", default="/nina/shell.html")
a = ap.parse_args()


class Redirect(BaseHTTPRequestHandler):
    def go(self):
        host = (self.headers.get("Host") or socket.gethostname() + ".local").strip()
        if host.startswith("["):  # [v6]:port
            host = host[: host.index("]") + 1]
        else:
            host = host.rsplit(":", 1)[0] if host.count(":") == 1 else host
        path = a.home if self.path in ("", "/") else self.path
        self.send_response(302)  # not 301: a browser would keep it for good
        self.send_header("Location", f"http://{host}:{a.to}{path}")
        self.send_header("Content-Length", "0")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()

    do_GET = do_HEAD = go

    def log_message(self, *_):
        pass


class Server(ThreadingHTTPServer):
    address_family = socket.AF_INET6  # [::] takes IPv4 too (pero.local resolves to both)
    daemon_threads = True

    def server_bind(self):
        self.socket.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 0)
        super().server_bind()


Server(("::", a.port), Redirect).serve_forever()
