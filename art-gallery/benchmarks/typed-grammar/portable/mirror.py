"""Pull project data and checkpoints over SSH. All credentials stay on the laptop."""
import argparse,hashlib,json,os,re,shlex,subprocess,sys,tempfile
from pathlib import Path
here=Path(__file__).resolve().parent
# Stream only changed files. The remote process holds each inode open so atomic
# checkpoint rotation cannot mix bytes from different steps.
remote=r'''
import os,sys,json,hashlib
from pathlib import Path
out=sys.stdout.buffer
known=json.load(sys.stdin)
root=Path(ROOT).expanduser()
if not root.is_dir():raise FileNotFoundError(root)
def send(p,name):
    with p.open('rb') as f:
        s=os.fstat(f.fileno())
        stamp=[s.st_size,s.st_mtime_ns]
        if known.get(name)==stamp:return
        out.write((json.dumps([name,stamp])+'\n').encode())
        h=hashlib.sha256()
        left=s.st_size
        while left:
            chunk=f.read(min(left,1024**2))
            if not chunk:raise EOFError(name)
            h.update(chunk)
            out.write(chunk)
            left-=len(chunk)
        out.write(h.digest())
# Scratch contains millions of disposable renders. Read only named inputs
# and the atomic rolling checkpoint for opted-in experiments.
runtime=root if 'training' in FOLDERS else root/'benchmarks/typed-grammar/portable/runtime'
if runtime.is_dir():
    runs={p.parent for p in runtime.glob('scratch/*/*/.backup-latest') if p.is_file() and not p.is_symlink()}
    runs.add(runtime/'scratch/keeper12088/mmd9')  # launched before opt-in existed
    for run in sorted(runs):
        if run.resolve()!=root.resolve()/run.relative_to(root):continue
        for name in ('config.json','target.npz','dataset.npz','latest.pt'):
            p=run/name
            if p.is_file() and not p.is_symlink():send(p,str(p.relative_to(root)))
for folder in FOLDERS:
    base=root/folder
    if not base.exists():continue
    for p in ([base] if base.is_file() else sorted(base.rglob('*'))):
        if p.is_symlink() or not p.is_file() or not p.resolve().is_relative_to(base.resolve()):continue
        rel=p.relative_to(root)
        if 'scratch' in rel.parts or 'src' in rel.parts:continue
        if folder=='runs':
            if p.name not in ('reference.pt','rolling.pt','best.pt','latest.pt'):continue
            if not any(k in rel.parts[1] for k in ['graph15','keeper','rloo']):continue
        elif p.suffix not in ('.json','.jsonl','.gz','.request','.pt','.npz','.bin','.idx','.txt','.png','.safetensors'):continue
        send(p,str(rel))
out.write(b'END\n')
'''
def sync(machine,folder,local):
    local.mkdir(exist_ok=True,parents=True)
    known={}
    for p in local.rglob('*'):
        if p.is_file():
            st=p.stat()
            known[str(p.relative_to(local))]=[st.st_size,st.st_mtime_ns]
    old=machine=='endymion'
    folders=['data/grammar-v2-million','runs'] if old else ['graphs','filter192','refill192','tokens','training','metadata','environment.txt']
    script=remote.replace('FOLDERS',repr(folders)).replace('ROOT',repr(folder))
    cmd="python3 -c 'exec(bytes.fromhex(\""+script.encode().hex()+"\"))'"
    if machine=='taranoke':
        cmd='~/prodegal/benchmarks/typed-grammar/portable/state/venv/bin/'+cmd
    if machine in ('endymion','kalachakra','aerlevsedi','taranoke'):args=[sys.executable,str(here/'../../title-lora/cuda/remote.py'),'--host',machine,cmd]
    else:
        if not re.fullmatch('[a-zA-Z0-9][a-zA-Z0-9._@-]*',machine):raise ValueError('Use an SSH alias')
        args=['ssh','-T','-oBatchMode=yes','-oConnectTimeout=15','-oServerAliveInterval=30','-oServerAliveCountMax=3',machine,cmd]
    count=size=0
    with tempfile.TemporaryFile() as inp:
        inp.write(json.dumps(known).encode());inp.seek(0)
        with subprocess.Popen(args,stdin=inp,stdout=subprocess.PIPE) as proc:
            try:
                while True:
                    line=proc.stdout.readline(65536)
                    if line==b'END\n':break
                    if not line:raise EOFError('SSH stream closed')
                    name,(n,mtime)=json.loads(line)
                    path=local/name
                    if not path.resolve().is_relative_to(local.resolve()) or Path(name).is_absolute() or n<0:raise ValueError(name)
                    path.parent.mkdir(parents=True,exist_ok=True)
                    tmp=path.with_name('.'+path.name+'.partial')
                    h=hashlib.sha256()
                    left=n
                    with tmp.open('wb') as f:
                        while left:
                            data=proc.stdout.read(min(left,1024**2))
                            if not data:raise EOFError(name)
                            h.update(data);f.write(data);left-=len(data)
                    if proc.stdout.read(32)!=h.digest():raise IOError('Bad digest '+name)
                    os.utime(tmp,ns=(mtime,mtime))
                    tmp.replace(path)
                    count+=1;size+=n
            except BaseException:
                proc.kill()
                raise
            if proc.wait():raise RuntimeError('SSH transfer failed')
    print('Mirrored',machine,count,size,flush=True)
if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('machine')
    p.add_argument('folder')
    a=p.parse_args()
    if not re.fullmatch('[a-zA-Z0-9][a-zA-Z0-9._@-]*',a.machine):p.error('Use an SSH alias')
    sync(a.machine,a.folder,here/'runtime'/'mirrors'/a.machine)
    if a.machine=='kalachakra':
        from number_publish import publish,publish_training
        publish_training()
        publish()
