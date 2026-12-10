"""Local-only static review server with a bounded PNG capture endpoint."""
import base64, http.server, json, pathlib, sys, threading, urllib.parse
root=pathlib.Path(__file__).resolve().parents[2]
output=pathlib.Path(sys.argv[1]).resolve()
manifest=json.loads((output/'manifest.json').read_text())
seeds=set(manifest['seeds'])
lock=threading.Lock()
port=int(sys.argv[2]) if len(sys.argv)>2 else 5175
class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs): super().__init__(*args,directory=str(root),**kwargs)
    def translate_path(self,path):
        url=urllib.parse.urlsplit(path).path
        if url.startswith('/review/'):
            candidate=(output/urllib.parse.unquote(url[len('/review/'):])).resolve()
            if candidate==output or output in candidate.parents: return str(candidate)
            return str(output/'missing')
        return super().translate_path(path)
    def do_POST(self):
        if self.path!='/capture': self.send_error(404);return
        if self.headers.get('Origin') not in (None,f'http://127.0.0.1:{port}'): self.send_error(403);return
        size=int(self.headers.get('Content-Length','0'))
        if size<=0 or size>6000000: self.send_error(413);return
        try:
            data=json.loads(self.rfile.read(size));seed=data['seed']
            if type(seed)!=int or seed not in seeds: raise ValueError('Unknown seed')
            images=[]
            for key,suffix in [('image',''),('structure','-structure')]:
                prefix='data:image/png;base64,'
                if not data[key].startswith(prefix): raise ValueError('Expected PNG')
                png=base64.b64decode(data[key][len(prefix):],validate=True)
                if not png.startswith(b'\x89PNG\r\n\x1a\n'): raise ValueError('Invalid PNG')
                images.append((output/'images'/f'{seed}{suffix}.png',png))
            with lock:
                for target,png in images: target.write_bytes(png)
                (output/'renderer-diagnostics.json').write_text(json.dumps(data['diagnostics'],indent=2))
            self.send_response(200);self.end_headers();self.wfile.write(b'ok')
        except (ValueError,KeyError,TypeError) as e: self.send_error(400,str(e))
http.server.ThreadingHTTPServer(('127.0.0.1',port),Handler).serve_forever()
