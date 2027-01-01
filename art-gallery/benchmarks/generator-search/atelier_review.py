"""Loopback preference service. Run via atelier-review.sh. Data lives outside dist."""
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import fcntl, hashlib, json, os, re, select, shutil, sqlite3, subprocess, threading, time
from PIL import Image

HERE = Path(__file__).resolve().parent
DATA = HERE / 'atelier-review-data'
RUNS = HERE / '../../dist/atelier/runs'
LIMIT, WORKERS, PORT = 500, 4, 8796
STUDY = 'atelier-explicit-v1'
ORIGINS = {'http://localhost:5173', 'http://127.0.0.1:5173'}
local = threading.local()
planning = threading.Lock()
wake = threading.Event()
workers = set()
phase = 'Starting'

def setup():
    global config
    DATA.mkdir(exist_ok=True)
    path = DATA/'study.json'
    if not path.exists():
        best = json.loads((RUNS/'best.json').read_bytes())
        ref = json.loads((RUNS/best['batches'][0]/'00.json').read_bytes())['lineage']['gallery']
        assert ref['revision'] == best['revision']
        config = dict(study=STUDY,revision=ref['revision'],plan=ref['plan'],firstKey=600000)
        path.with_suffix('.tmp').write_text(json.dumps(config))
        path.with_suffix('.tmp').replace(path)
    config = json.loads(path.read_bytes())
    with db() as con:
        con.executescript("""
        CREATE TABLE IF NOT EXISTS draws(id INTEGER PRIMARY KEY, source INTEGER UNIQUE, sha TEXT UNIQUE,
            vote INTEGER CHECK (vote IN (-1,1)), voted_at INTEGER);
        CREATE INDEX IF NOT EXISTS labels ON draws(vote) WHERE vote IS NOT NULL;
        CREATE TABLE IF NOT EXISTS progress(id INTEGER PRIMARY KEY, reached INTEGER, paused INTEGER, version INTEGER);
        INSERT OR IGNORE INTO progress VALUES (1,0,0,0);
        """)

def db():
    if not hasattr(local,'con'):
        local.con = sqlite3.connect(DATA/'review.sqlite', timeout=15)
    return local.con

def source_key(page):
    path=DATA/f'page-{page}.key'
    return int(path.read_text()) if path.exists() else config['firstKey']+page

def snapshot(export=False,version=None):
    con = db()
    with con:
        con.execute('BEGIN')
        reached,paused,v = con.execute('SELECT reached,paused,version FROM progress').fetchone()
        total = con.execute('SELECT coalesce(max(id),0) FROM draws').fetchone()[0]
        if export:
            rows = [dict(id=i,source=s,key=source_key(s//64),index=s%64,sha256=h,
                         label='like' if vote==1 else 'dislike',votedAt=t)
                    for i,s,h,vote,t in con.execute('SELECT * FROM draws WHERE vote IS NOT NULL ORDER BY id')]
            return dict(**config,labels=rows)
        status = dict(**config,total=total,reached=reached,paused=bool(paused),version=v,
                      buffered=total-reached,limit=LIMIT,phase=phase)
        if v!=version:
            status['votes'] = dict(con.execute('SELECT id,vote FROM draws WHERE vote IS NOT NULL'))
        return status

def update(data):
    with db() as con:
        if 'vote' in data:
            i,v = data['id'],data['vote']
            if type(i)!=int or type(v)!=int or v not in (-1,0,1):raise ValueError()
            if not con.execute('UPDATE draws SET vote=?,voted_at=? WHERE id=?',
                               (v or None,int(time.time()*1000) if v else None,i)).rowcount:raise ValueError()
            con.execute('UPDATE progress SET version=version+1')
        elif 'reached' in data:
            i=data['reached']
            if type(i)!=int or not (0<i<=2147483647):raise ValueError()
            con.execute('UPDATE progress SET reached=max(reached,?) WHERE EXISTS (SELECT 1 FROM draws WHERE id=?)',(i,i))
        elif type(data.get('paused'))==bool:
            con.execute('UPDATE progress SET paused=?',(data['paused'],))
        else:raise ValueError()
    wake.set()

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def handle(self):
        try:super().handle()
        except (BrokenPipeError, ConnectionResetError):pass  # A tile scrolled out of view.
    def reply(self,obj,status=200):
        raw=json.dumps(obj,separators=(',',':')).encode()
        self.send_response(status)
        self.send_header('Content-Type','application/json')
        self.send_header('Content-Length',str(len(raw)))
        self.send_header('Cache-Control','no-store')
        if self.headers.get('Origin') in ORIGINS:
            self.send_header('Access-Control-Allow-Origin',self.headers['Origin'])
        self.end_headers()
        self.wfile.write(raw)
    def do_GET(self):
        if self.headers.get('Host') not in ('localhost:'+str(PORT),'127.0.0.1:'+str(PORT)):return self.send_error(403)
        if self.path=='/export':return self.reply(snapshot(export=True))
        m=re.fullmatch(r'/state(?:\?v=(\d+))?',self.path)
        if m:return self.reply(snapshot(version=int(m[1]) if m[1] else None))
        m=re.fullmatch(r'/art/(\d{1,10})\.webp',self.path)
        if m:
            src=db().execute('SELECT source FROM draws WHERE id=?',(int(m[1]),)).fetchone()
            if src:
                path=DATA/f'{src[0]}.webp'
                self.send_response(200)
                self.send_header('Content-Type','image/webp')
                self.send_header('Content-Length',str(path.stat().st_size))
                self.send_header('Cache-Control','private, max-age=31536000, immutable')
                self.end_headers()
                with path.open('rb') as f:shutil.copyfileobj(f,self.wfile)
                return
        self.send_error(404)
    def do_POST(self):
        if self.headers.get('Origin') not in ORIGINS or self.path!='/update':return self.send_error(403)
        try:
            size=int(self.headers['Content-Length'])
            if not 0<size<256:raise ValueError()
            update(json.loads(self.rfile.read(size)))
        except (KeyError,ValueError,TypeError,OverflowError):return self.reply({},400)
        self.reply({'ok':True})

def command(task):
    p=getattr(local,'node',None)
    if not p or p.poll() is not None:
        p=local.node=subprocess.Popen(['node','atelier-review.mjs'],cwd=HERE,stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
        workers.add(p)
    try:
        p.stdin.write(json.dumps(task)+'\n')
        p.stdin.flush()
        if not select.select([p.stdout],[],[],480)[0]:raise TimeoutError('Atelier render timeout')
        line=p.stdout.readline().rstrip()
        if line!='OK':raise RuntimeError(line[:1200] or 'worker exited')
    except Exception:
        p.kill()
        p.wait()
        workers.discard(p)
        raise

def render(source):
    page,slot=divmod(source,64)
    plan=DATA/f'page-{page}.json'
    work=DATA/str(source)
    # Resume work completed beyond the published prefix after a restart.
    output=work.with_suffix('.webp')
    if output.exists() and work.with_suffix('.json').exists():
        return hashlib.sha256(output.read_bytes()).hexdigest()
    for attempt in range(3):
        try:
            with planning:
                if not plan.exists():
                    temp=plan.with_suffix('.tmp')
                    # A rejected portfolio must not wedge the queue at one seed forever.
                    for replacement in range(4):
                        key=config['firstKey']+page+replacement*2000000
                        try:
                            command(dict(plan=config['plan'],revision=config['revision'],key=key,page=page,dest=str(temp)))
                            break
                        except RuntimeError as exc:
                            print(time.ctime(),'portfolio',key,'failed',exc,flush=True)
                            if replacement==3:raise
                            time.sleep(2**replacement)
                    plan.with_suffix('.key').write_text(str(key))
                    temp.replace(plan)
            command(dict(source=str(plan),index=slot,dest=str(work)))
            rgba=work.with_suffix('.rgba')
            im=Image.frombytes('RGBA',(900,900),rgba.read_bytes())
            rgba.unlink()
            tmp=work.with_suffix('.part')
            im.save(tmp,'WEBP',lossless=True,method=1)
            with Image.open(tmp) as check:
                assert check.size==(900,900)
                check.load()
            digest=hashlib.sha256(tmp.read_bytes()).hexdigest()
            tmp.replace(work.with_suffix('.webp'))
            return digest
        except Exception as exc:
            print(time.ctime(),'source',source,'attempt',attempt+1,repr(exc),flush=True)
            if attempt<2:time.sleep(3*2**attempt)
    return None

def generate():
    global phase
    con=db()
    source=con.execute('SELECT coalesce(max(source),-1)+1 FROM draws').fetchone()[0]
    pending={}
    failed=0
    with ThreadPoolExecutor(WORKERS) as pool:
        while not (DATA/'STOP').exists():
            state=snapshot(version=-1)
            space=LIMIT-state['buffered']-len(pending)
            phase='Paused' if state['paused'] else 'Disk space low' if shutil.disk_usage(DATA).free<8*1024**3 else 'Full' if not pending and not space else 'Rendering'
            if phase=='Rendering':
                while space>0 and len(pending)<WORKERS*3:
                    pending[source]=pool.submit(render,source)
                    space-=1
                    source+=1
            if not pending:
                # Release the native renderer heaps while the queue is idle.
                if not wake.wait(60):
                    for p in list(workers):
                        p.terminate()
                        p.wait()
                        workers.discard(p)
                wake.clear()
                continue
            # Publish in source order, including slow renders.
            first=next(iter(pending))
            digest=pending.pop(first).result()
            if digest:
                with con:
                    added=con.execute('INSERT OR IGNORE INTO draws(source,sha) VALUES (?,?)',(first,digest)).rowcount
                if added:
                    failed=0
                    if state['total']%25==0:print(time.ctime(),'published',state['total']+1,flush=True)
                    continue
            print(time.ctime(),'replacing failed or duplicate source',first,flush=True)
            failed+=1
            if failed>=3:raise RuntimeError('Repeated generator failure')

if __name__=='__main__':
    DATA.mkdir(exist_ok=True)
    with (DATA/'service.lock').open('a') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        setup()
        with ThreadingHTTPServer(('127.0.0.1',PORT),Handler) as server:
            threading.Thread(target=server.serve_forever,daemon=True).start()
            try:generate()
            finally:
                for p in list(workers):p.terminate()
                server.shutdown()
