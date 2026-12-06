from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
import json
ROOT=Path(__file__).resolve().parents[2]
class Handler(SimpleHTTPRequestHandler):
 def __init__(self,*args,**kwargs):super().__init__(*args,directory=str(ROOT),**kwargs)
 def do_POST(self):
  if self.path not in ['/benchmark-results','/benchmark-export-results']:self.send_error(404);return
  n=int(self.headers.get('Content-Length','0'))
  if n>2000000:self.send_error(413);return
  data=json.loads(self.rfile.read(n));(ROOT/'benchmarks/gpu'/('export-results.json' if self.path=='/benchmark-export-results' else 'browser-results.json')).write_text(json.dumps(data,indent=2))
  self.send_response(200);self.end_headers();self.wfile.write(b'ok')
ThreadingHTTPServer(('127.0.0.1',5174),Handler).serve_forever()
