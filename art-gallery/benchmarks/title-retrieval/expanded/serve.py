"""Local-only index builder endpoint. Review itself works on normal gallery server."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
import json
ROOT=Path(__file__).resolve().parents[3]/'dist'
OUT=Path(__file__).resolve().parent
class Handler(SimpleHTTPRequestHandler):
 def __init__(self,*a,**k): super().__init__(*a,directory=str(ROOT),**k)
 def end_headers(self):
  self.send_header('Cache-Control','no-store');self.send_header('Cross-Origin-Opener-Policy','same-origin');self.send_header('Cross-Origin-Embedder-Policy','credentialless');super().end_headers()
 def do_POST(self):
  if self.path!='/title-bank/save-index':self.send_error(404);return
  origin=self.headers.get('Origin')
  if origin!='http://127.0.0.1:5187':self.send_error(403);return
  n=int(self.headers.get('Content-Length',0))
  if not 0<n<=50000000:self.send_error(413);return
  try:
   d=json.loads(self.rfile.read(n))
   assert isinstance(d.get('rows'),list) and len(d['rows'])<=1000
   (OUT/'vectors.partial.json').write_text(json.dumps(d))
   (OUT/'vectors.partial.json').replace(OUT/'vectors.json')
  except Exception as e:self.send_error(400,str(e));return
  self.send_response(200);self.end_headers();self.wfile.write(b'ok')
ThreadingHTTPServer(('127.0.0.1',5187),Handler).serve_forever()
