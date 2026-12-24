"""Live, read-only feed of counters and exact discarded swatches. Stops with the job."""
import json,os,signal,sys,subprocess,threading,time,fcntl
from pathlib import Path

base=Path(__file__).resolve().parent
root=base/'../../../dist/graph-render/data'
root.mkdir(parents=True,exist_ok=True)
lock=(base/'cache'/'filter-sync.lock')
lock.parent.mkdir(exist_ok=True)
guard=lock.open('a')
fcntl.flock(guard,fcntl.LOCK_EX|fcntl.LOCK_NB)
remote="""import json,time,pathlib
p=pathlib.Path('data/grammar-v2-million/filter192')
start=OFFSET
while True:
    status=json.loads((p/'status.json').read_text())
    end=status['shards']
    if start>end:start=0
    blocks=[json.loads((p/f'part-{i:04d}.json').read_text())['discarded'] for i in range(start,end)]
    print(json.dumps([status,start,blocks],separators=(',',':')),flush=True)
    start=end
    if status['phase'] in ('complete','failed'):break
    time.sleep(6)
"""
def save(name,data):
    tmp=root/(name+'.tmp')
    tmp.write_text(json.dumps(data,separators=(',',':')))
    tmp.replace(root/name)
blocks=[]
def sync():
    cmd="cd ~/prodegal; python3 -c 'exec(bytes.fromhex(\""+remote.replace('OFFSET',str(len(blocks))).encode().hex()+"\"))'"
    with subprocess.Popen([sys.executable,base/'../../title-lora/cuda/remote.py',cmd],stdout=subprocess.PIPE,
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
                status,offset,new=json.loads(line)
                blocks[offset:]=new
                assert status['shards']==len(blocks)
                for group in range(offset//25,(len(blocks)+24)//25):
                    if new:save(f'colors-{group}.json',[item for block in blocks[group*25:group*25+25] for item in block])
                status['groups']=[sum(map(len,blocks[i:i+25])) for i in range(0,len(blocks),25)]
                status['synced']=time.time()
                save('status.json',status)
                if status['phase'] in ('complete','failed'):return True
        finally:
            if proc.poll() is None:timeout()
while True:
    try:
        if sync():break
    except Exception as error:
        print(time.ctime(),error,file=sys.stderr,flush=True)
        blocks.clear()
    time.sleep(10)
