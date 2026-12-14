"""Serve the gallery on loopback; revalidate assets after local edits."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

if __name__ == '__main__':
    root = Path(__file__).resolve().parents[1] / 'dist'
    server = ThreadingHTTPServer(('127.0.0.1', 5173), partial(Handler, directory=str(root)))
    print('ProDeGal: http://localhost:5173/', flush=True)
    server.serve_forever()
