from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
import json
import argparse
parser=argparse.ArgumentParser();parser.add_argument("--baseline");parser.add_argument("--port",type=int,default=5174);args=parser.parse_args()
ROOT=Path(__file__).resolve().parents[2]
class Handler(SimpleHTTPRequestHandler):
 def __init__(self,*args,**kwargs):super().__init__(*args,directory=str(ROOT),**kwargs)
 def translate_path(self,path):
  if args.baseline and path.startswith("/baseline/"):
   root=Path(args.baseline).resolve();target=(root/path.split("?",1)[0][10:]).resolve()
   if target.is_relative_to(root):return str(target)
  return super().translate_path(path)
 def do_POST(self):
  if self.path not in ['/benchmark-demand-results','/benchmark-exact-results','/benchmark-exact-live-results','/benchmark-rejection-live-results','/benchmark-rejection-results','/benchmark-progressive-live-results','/benchmark-progressive-results','/benchmark-audit-results','/benchmark-flame-preview-results','/benchmark-flame-results','/benchmark-results','/benchmark-export-results','/benchmark-resident-results','/benchmark-vector-results','/benchmark-cache-results','/benchmark-mixed-results','/benchmark-mixed-preview-results','/benchmark-cpu-results','/benchmark-cpu-preview-results']:self.send_error(404);return
  n=int(self.headers.get('Content-Length','0'))
  if n>2000000:self.send_error(413);return
  data=json.loads(self.rfile.read(n));(ROOT/'benchmarks/gpu'/('demand-results.json' if self.path=='/benchmark-demand-results' else 'exact-results.json' if self.path=='/benchmark-exact-results' else 'exact-live-results.json' if self.path=='/benchmark-exact-live-results' else 'rejection-live-results.json' if self.path=='/benchmark-rejection-live-results' else 'rejection-results.json' if self.path=='/benchmark-rejection-results' else 'progressive-live-results.json' if self.path=='/benchmark-progressive-live-results' else 'progressive-results.json' if self.path=='/benchmark-progressive-results' else 'audit-results.json' if self.path=='/benchmark-audit-results' else 'flame-preview-results.json' if self.path=='/benchmark-flame-preview-results' else 'flame-results.json' if self.path=='/benchmark-flame-results' else 'cpu-preview-results.json' if self.path=='/benchmark-cpu-preview-results' else 'cpu-results.json' if self.path=='/benchmark-cpu-results' else 'mixed-preview-results.json' if self.path=='/benchmark-mixed-preview-results' else 'mixed-results.json' if self.path=='/benchmark-mixed-results' else 'cache-results.json' if self.path=='/benchmark-cache-results' else 'vector-results.json' if self.path=='/benchmark-vector-results' else 'resident-results.json' if self.path=='/benchmark-resident-results' else 'export-results.json' if self.path=='/benchmark-export-results' else 'browser-results.json')).write_text(json.dumps(data,indent=2))
  self.send_response(200);self.end_headers();self.wfile.write(b'ok')
ThreadingHTTPServer(('127.0.0.1',args.port),Handler).serve_forever()
