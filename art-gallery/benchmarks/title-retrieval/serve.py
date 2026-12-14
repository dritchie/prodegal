from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
import json,sys
ROOT=Path(__file__).resolve().parents[2]/'dist'
RESULTS=Path(__file__).resolve().parent
class Handler(SimpleHTTPRequestHandler):
 def __init__(self,*args,**kwargs):super().__init__(*args,directory=str(ROOT),**kwargs)
 def end_headers(self):
  self.send_header('Cache-Control','no-store');self.send_header('Cross-Origin-Opener-Policy','same-origin');self.send_header('Cross-Origin-Embedder-Policy','credentialless');super().end_headers()
 def do_POST(self):
  name=self.path.removeprefix('/title-results/')
  if name not in ['webgpu','wasm','features','review','overhead']:self.send_error(404);return
  n=int(self.headers.get('Content-Length',0))
  if n>10000000:self.send_error(413);return
  data=json.loads(self.rfile.read(n));(RESULTS/(name+'.json')).write_text(json.dumps(data))
  self.send_response(200);self.end_headers();self.wfile.write(b'ok')
ThreadingHTTPServer(('127.0.0.1',int(sys.argv[1]) if len(sys.argv)>1 else 5184),Handler).serve_forever()
