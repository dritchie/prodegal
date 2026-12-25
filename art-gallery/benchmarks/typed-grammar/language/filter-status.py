"""Live, read-only feed of counters and exact discarded swatches. Stops with the job."""
import json,os,signal,sys,subprocess,threading,time,fcntl
from pathlib import Path

base=Path(__file__).resolve().parent
root=base/'../../../dist/graph-render/data'
kal='--kalachakra' in sys.argv
if kal:root=root/'kalachakra'
root.mkdir(parents=True,exist_ok=True)
lock=(base/'cache'/('kalachakra.lock' if kal else 'filter-sync.lock'))
lock.parent.mkdir(exist_ok=True)
guard=lock.open('a')
fcntl.flock(guard,fcntl.LOCK_EX|fcntl.LOCK_NB)
remote="import json,time,pathlib\n"
if kal:
    remote+="""p=pathlib.Path('benchmarks/typed-grammar/portable/runtime/filter192')
g=p.parent/'graphs'
while True:
    info=json.loads((g/'status.json').read_text())
    check=g/'verification.json'
    v=json.loads(check.read_text()) if check.exists() else dict(phase='pending',updated=0,verified=0,targeted=0)
    print(json.dumps(dict(generation=info,verification=v)),flush=True)
    if (p/'status.json').exists():break
    time.sleep(6)
"""
else:
    remote+="p=pathlib.Path('data/grammar-v2-million/filter192')\n"
remote+="""
start=OFFSET
while True:
    status=json.loads((p/'status.json').read_text())
    end=status['shards']
    if start>end:start=0
    def report(i):
        root=p/'archive' if status.get('recovered') and i<612 else p
        return json.loads((root/f'part-{i:04d}.json').read_text())['discarded']
    blocks=[report(i) for i in range(start,end)]
    print(json.dumps([status,start,blocks],separators=(',',':')),flush=True)
    start=end
    if status['phase']=='complete':break
    time.sleep(6)
"""
def save(name,data):
    tmp=root/(name+'.tmp')
    tmp.write_text(json.dumps(data,separators=(',',':')))
    tmp.replace(root/name)
blocks=[]
def sync():
    cmd="cd ~/prodegal; python3 -c 'exec(bytes.fromhex(\""+remote.replace('OFFSET',str(len(blocks))).encode().hex()+"\"))'"
    with subprocess.Popen([sys.executable,base/'../../title-lora/cuda/remote.py','--host','kalachakra' if kal else 'endymion',cmd],stdout=subprocess.PIPE,
                          stdin=subprocess.DEVNULL,start_new_session=True,text=True) as proc:
        def timeout():
            try:os.killpg(proc.pid,signal.SIGKILL)
            except ProcessLookupError:pass
        try:
            while True:
                timer=threading.Timer(75,timeout)
                timer.start()
                try:line=proc.stdout.readline()
                finally:timer.cancel()
                if not line:return False
                payload=json.loads(line)
                if isinstance(payload,dict):
                    save('corpus.json',payload)
                    continue
                status,offset,new=payload
                blocks[offset:]=new
                assert status['shards']==len(blocks)
                for group in range(offset//25,(len(blocks)+24)//25):
                    if new:save(f'colors-{group}.json',[item for block in blocks[group*25:group*25+25] for item in block])
                status['groups']=[sum(map(len,blocks[i:i+25])) for i in range(0,len(blocks),25)]
                status['synced']=time.time()
                save('status.json',status)
                if status['phase']=='complete':return True
        finally:
            if proc.poll() is None:timeout()
while True:
    try:
        if sync():break
    except Exception as error:
        print(time.ctime(),error,file=sys.stderr,flush=True)
        blocks.clear()
    time.sleep(10)
