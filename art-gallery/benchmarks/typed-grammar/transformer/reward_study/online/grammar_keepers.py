"""Local supplementary review. Start from reward_study with python online/grammar_keepers.py."""
import fcntl,gzip,hashlib,io,json,subprocess,sys,tarfile,threading,time,traceback
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from keeper_e10_render import render,save

port=8789
study='grammar-keepers-v1'
d=Path('online/grammar_live')
out=Path('../../../../dist/graph-training/rloo/keeper-e10/grammar-live')
manifest=d/'manifest.json'
votes=d/'votes.json'
lock=threading.Lock()
status='Starting'
limit=200

def fetch(part):
    stem=f'part-{part:04d}'
    report=d/(stem+'.json')
    shard=d/(stem+'.jsonl.gz')
    if not report.exists() or not shard.exists():
        cmd=f'cd ~/prodegal/benchmarks/typed-grammar/portable/runtime/filter192 && test -f {report.name} && tar cf - {report.name} {shard.name}'
        blob=subprocess.check_output([sys.executable,'../../../title-lora/cuda/remote.py','--host','kalachakra',cmd],timeout=150)
        with tarfile.open(fileobj=io.BytesIO(blob)) as archive:
            meta=archive.extractfile(report.name).read()
            raw=archive.extractfile(shard.name).read()
        if hashlib.sha256(raw).hexdigest()!=json.loads(meta)['sha256']:raise ValueError('Transfer mismatch')
        for path,data in [(shard,raw),(report,meta)]:
            tmp=path.with_suffix('.tmp')
            tmp.write_bytes(data)
            tmp.replace(path)
    info=json.loads(report.read_text())
    if info.get('recovered'):
        raise ValueError('Review requires directly screened graphs')
    raw=shard.read_bytes()
    assert hashlib.sha256(raw).hexdigest()==info['sha256']
    rows=[json.loads(line) for line in gzip.decompress(raw).splitlines()]
    assert len(rows)==info['kept']
    rejected={a[0] for a in info['discarded']+info['errors']}
    assert all(r['id'] not in rejected for r in rows)
    if part<1000:
        assert {r['id'] for r in rows}==set(range(part*1000,(part+1)*1000))-rejected
    return rows

def room():
    return 0 if ballot['paused'] else limit-len(book['items'])+len(ballot['viewed'])

def draw(row):
    return render(row['id'],dict(stage='ready',graph=row['g']),d=d,out=out,thumbnail=False)

def supply():
    global status
    rows=None
    seen={r['sha'] for r in book['items']}
    with ThreadPoolExecutor(6) as pool:
        while True:
            try:
                with lock:n=min(6,room())
                if n<=0:
                    status='Ready'
                    time.sleep(.5)
                    continue
                # Parts 6–611 use reconstructed history with incomplete error IDs.
                # Continue from the first directly screened shard on Kalachakra.
                if book['part']==6 and book['offset']==0:
                    book.update(part=612,source='kalachakra',handoff=len(book['items']))
                    save(manifest,book)
                if rows is None:
                    status='Fetching accepted graphs'
                    rows=fetch(book['part'])
                i=book['offset']
                if i==len(rows):
                    book.update(part=book['part']+1,offset=0)
                    rows=None
                    save(manifest,book)
                    continue
                status='Rendering at 900 × 900'
                batch=rows[i:i+n]
                for row,r in zip(batch,pool.map(draw,batch)):
                    with lock:
                        if r['status']!='ok':book['failed']+=1
                        elif r['sha'] in seen:book['duplicates']+=1
                        else:
                            seen.add(r['sha'])
                            book['items'].append(dict(id=r['id'],sha=r['sha'],part=book['part'],seed=row['seed'],target=row['target']))
                        book['offset']+=1
                        save(manifest,book)
            except Exception:
                traceback.print_exc()
                status='Retrying in 15 seconds'
                time.sleep(15)

def sync(data):
    if data.get('study')!=study:raise ValueError('Wrong study')
    items=book['items']
    if 'votes' in data:
        v=data['votes']
        viewed=set(v['viewed'])
        keep=set(v['keepers'])
        if not (keep<=viewed<=set(r['id'] for r in items)):raise ValueError('Unknown draw')
        if not set(ballot['viewed'])<=viewed:raise ValueError('Reload to recover saved votes')
        rows=[r for r in items if r['id'] in viewed]
        updated=dict(study=study,viewed=[r['id'] for r in rows],hashes=[r['sha'] for r in rows],
                     keepers=[r['id'] for r in rows if r['id'] in keep],paused=bool(data['paused']))
        if updated!=ballot:
            save(votes,updated)
            ballot.update(updated)
    return dict(items=items[max(0,int(data['offset'])):],status=status,training=dict(status='idle'),
                saved=ballot.copy() if data.get('restore') else None)

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def do_POST(self):
        origin=self.headers.get('Origin')
        if (origin not in ('http://localhost:5173','http://127.0.0.1:5173') or
            self.headers.get('Host') not in (f'localhost:{port}',f'127.0.0.1:{port}') or self.path!='/more'):
            return self.send_error(403)
        try:
            size=int(self.headers.get('Content-Length',0))
            if not 0<size<=8000000:raise ValueError('Bad size')
            data=json.loads(self.rfile.read(size))
            with lock:result=sync(data)
            code=200
        except (TypeError,KeyError,ValueError) as exc:
            result=dict(message=str(exc))
            code=400
        raw=json.dumps(result).encode()
        self.send_response(code)
        self.send_header('Access-Control-Allow-Origin',origin)
        self.send_header('Content-Type','application/json')
        self.send_header('Content-Length',str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

def serve(producer):
    global book,ballot
    for p in (d,out):p.mkdir(parents=True,exist_ok=True)
    guard=(d/'lock').open('a')
    fcntl.flock(guard,fcntl.LOCK_EX|fcntl.LOCK_NB)
    book=json.loads(manifest.read_text()) if manifest.exists() else dict(study=study,part=0,offset=0,failed=0,duplicates=0,items=[])
    ballot=json.loads(votes.read_text()) if votes.exists() else dict(study=study,viewed=[],keepers=[],hashes=[],paused=False)
    server=ThreadingHTTPServer(('127.0.0.1',port),Handler)
    threading.Thread(target=producer,daemon=True).start()
    server.serve_forever()

if __name__=='__main__':serve(supply)
