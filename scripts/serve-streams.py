#!/usr/bin/env python3
"""Dev-only content origin: serves fixtures/streams with CORS so browser players on another port can fetch manifests
and segments. Usage: python3 scripts/serve-streams.py [port=8091]. Stand-in for a CDN; never used in production."""
import functools, http.server, os, sys
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "fixtures", "streams")
class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".mpd": "application/dash+xml", ".m4s": "video/iso.segment", ".m3u8": "application/vnd.apple.mpegurl", ".ts": "video/mp2t"}
    def end_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*"); super().end_headers()
port = int(sys.argv[1]) if len(sys.argv) > 1 else 8091
http.server.ThreadingHTTPServer(("0.0.0.0", port), functools.partial(Handler, directory=ROOT)).serve_forever()
