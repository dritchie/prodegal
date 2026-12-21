"""Local demand and training service for the static epoch-10 gallery."""
import json,time,sys,subprocess,threading,traceback,gzip,fcntl
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from keeper_e10_draw import fetch,d,out
from keeper_e10_render import render,save
from keeper_e10_train import validate
lock=threading.Lock()
origins={'http://localhost:5173','http://127.0.0.1:5173'}
state=d/'train-state.json'
def train():
    with (d/'fit.log').open('ab') as log:
        code=subprocess.call([sys.executable,'-u','online/keeper_e10_train.py',str(d/'votes.json')],stdout=log,stderr=log)
    if code:save(state,dict(status='failed',message='Evaluation paused. Your ballot is saved. Retry or check fit.log.'))
study='epoch10-keepers-v1'
manifest=out/'manifest.json'
if not manifest.exists():save(manifest,dict(study=study,sampled=0,items=[],duplicates=0))
book=json.loads(manifest.read_text())
seen={r['sha'] for r in book['items']}
through=0
BUFFER=200
status='Ready'
def wanted():
    return len(book['items'])<through
def supply():
    global status
    with ThreadPoolExecutor(8) as pool:
        while True:
            try:
                if not wanted():
                    status='Ready'
                    time.sleep(.5)
                    continue
                start=book['sampled']
                b=start//64
                batch=d/f'{b}.json.gz'
                if not batch.exists():
                    status='Sampling epoch 10 on Endymion'
                    fetch(b,b+1)
                rows=json.loads(gzip.decompress(batch.read_bytes()))['rows']
                status='Rendering at 900 × 900'
                def work(j):
                    if wanted():return render(j,rows[j%64])
                stop=min((b+1)*64,start+through-len(book['items']))
                jobs=[pool.submit(work,j) for j in range(start,stop)]
                for i,job in enumerate(jobs,start):
                    r=job.result()
                    if r is None:break
                    assert r['id']==i
                    book['sampled']=i+1
                    if r['status']=='ok':
                        if r['sha'] in seen:book['duplicates']+=1
                        else:
                            seen.add(r['sha'])
                            book['items'].append(dict(id=i,sha=r['sha']))
                    save(manifest,book)
                for job in jobs:job.result()
            except Exception:
                traceback.print_exc()
                status='Retrying generation'
                time.sleep(10)
class Handler(BaseHTTPRequestHandler):
    def reply(self,result,code=200):
        raw=json.dumps(result).encode()
        self.send_response(code)
        self.send_header('Access-Control-Allow-Origin',self.headers['Origin'])
        self.send_header('Content-Type','application/json')
        self.send_header('Content-Length',str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)
    def do_POST(self):
        global through
        if self.headers.get('Origin') not in origins or self.headers.get('Host') not in ('127.0.0.1:8787','localhost:8787'):
            return self.send_error(403)
        try:
            size=int(self.headers.get('Content-Length','0'))
            if not 0<size<=8000000:raise ValueError('Bad request size')
            data=json.loads(self.rfile.read(size))
            with lock:
                current=json.loads(state.read_text()) if state.exists() else dict(status='idle')
                if self.path=='/more':
                    if data.get('study')!=study:raise ValueError('Wrong study')
                    if current['status']=='idle' and data['through']>0:
                        # A bounded outstanding request survives browser timer suspension.
                        # A foreground scroll can still request the next screen after skipped rows.
                        count=len(book['items'])
                        requested=min(count+132,int(data['through']))
                        if 'viewed' in data:
                            viewed=max(0,min(count,int(data['viewed'])))
                            requested=max(requested,viewed+BUFFER)
                        through=requested
                    else:
                        through=0
                    return self.reply(dict(status=status,training=current,items=book['items'][max(0,int(data['offset'])):]))
                if self.path=='/train':
                    if current['status'] in ('running','done'):return self.reply(current)
                    # The first submitted snapshot stays fixed across retries.
                    ballot=d/'votes.json'
                    if ballot.exists():data=json.loads(ballot.read_text())
                    ids,y=validate(data)
                    from keeper_e10_train import families,split
                    split(families(ids),y)
                    through=0
                    save(ballot,data)
                    current=dict(status='running',message='Preparing frozen image features')
                    save(state,current)
                    threading.Thread(target=train,daemon=True).start()
                    return self.reply(current)
                self.send_error(404)
        except (ValueError,KeyError,TypeError) as e:self.reply(dict(message=str(e)),400)
if __name__=='__main__':
    guard=(d/'service.lock').open('a')
    fcntl.flock(guard,fcntl.LOCK_EX|fcntl.LOCK_NB)
    server=ThreadingHTTPServer(('127.0.0.1',8787),Handler)
    if state.exists() and json.loads(state.read_text())['status']=='running':
        save(state,dict(status='failed',message='Interrupted. Retry the saved ballot.'))
    threading.Thread(target=supply,daemon=True).start()
    server.serve_forever()
