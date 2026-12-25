"""Append-only, incremental research snapshots. Only publish a manifest after read-back."""
import argparse, datetime, fcntl, gzip, hashlib, json, os, shutil, tempfile, time, zipfile
from pathlib import Path

here=Path(__file__).resolve().parent
root=(here/'../../../..').resolve()
state=here/'state'
drive=Path.home()/'Library/CloudStorage/GoogleDrive-daniel_ritchie@brown.edu/My Drive'
default=drive/'Prodegal research backups'
bench=root/'art-gallery/benchmarks'
grammar=bench/'typed-grammar'
dist=root/'art-gallery/dist'

def sources():
    for folder in [grammar/'transformer/reward_study',dist/'graph-training',dist/'graph-model/assets',
                   dist/'graph-render/data',dist/'graph-corpus',here/'runtime',bench/'title-lora/work']:
        for p in folder.rglob('*'):
            if p.name=='backup-status.json':continue
            if p.suffix.lower()=='.png' and here/'runtime' not in p.parents:continue
            if p.suffix.lower() in {'.npz','.png','.pt','.pth','.safetensors','.json','.jsonl','.gz','.zip','.webp','.bin','.npy','.idx','.request','.csv','.txt','.mjs','.py','.yaml','.model'}:
                if not any(x in p.parts for x in ['__pycache__','.venv','node_modules','mock']) and not p.name.startswith('.'):
                    yield p
    for p in [grammar/'language/cache/source.tar.gz',root/'AGENTS.md']:
        if p.is_file():yield p
    for folder in [grammar/'language',here,grammar/'renderer',grammar/'transformer']:
        for p in folder.iterdir():
            if p.suffix in {'.sh','.py','.mjs','.md','.cu','.cpp','.h','.cuh','.txt'}:yield p
    for p in (dist/'models').rglob('*.onnx'):yield p

def atomic(path,data):
    tmp=path.with_name('.'+path.name+'.partial')
    tmp.write_bytes(data)
    tmp.replace(path)

def safe(name):
    p=Path(name)
    if p.is_absolute() or '..' in p.parts or not p.parts:raise ValueError(name)
    return p

def check_pack(src,entries,dest=None):
    with zipfile.ZipFile(src) as z:
        for name,sha in entries.items():
            data=z.read(name)
            if hashlib.sha256(data).hexdigest()!=sha:raise ValueError(name)
            if dest is not None:
                path=dest/safe(name)
                path.parent.mkdir(parents=True,exist_ok=True)
                atomic(path,data)

def backup(dest):
    if dest==default and not drive.is_dir():raise RuntimeError('Brown Drive is not mounted')
    state.mkdir(exist_ok=True)
    with (state/'backup.lock').open('a') as guard:
        fcntl.flock(guard,fcntl.LOCK_EX|fcntl.LOCK_NB)
        snapshot,files=snapshot_files(dest)
        if dest==default:
            status=dist/'graph-render/data/backup-status.json'
            status.parent.mkdir(exist_ok=True,parents=True)
            atomic(status,json.dumps(dict(checked=time.time(),snapshot=snapshot,files=len(files),
                   size=sum(v['stamp'][0] for v in files.values()),
                   mirrored=sum('/mirrors/' in k for k in files))).encode())

def snapshot_files(dest):
    dest.mkdir(parents=True,exist_ok=True)
    (dest/'packs').mkdir(exist_ok=True)
    (dest/'snapshots').mkdir(exist_ok=True)
    cache=state/('index-'+hashlib.sha256(str(dest.resolve()).encode()).hexdigest()[:12]+'.json')
    files=json.loads(cache.read_bytes()) if cache.exists() else {}
    existing={p.name for p in (dest/'packs').glob('*.zip')}
    changed=[]
    for p in sources():
        if p.is_symlink() or not p.is_file():continue
        name=str(p.relative_to(root))
        st=p.stat()
        prev=files.get(name,{})
        if prev.get('stamp')==[st.st_size,st.st_mtime_ns] and prev.get('pack') in existing:continue
        priority=0 if 'vote' in p.name or p.name in ('keeper.npz','source.tar.gz','manifest.json') else 2 if p.suffix in ('.webp','.onnx') else 1
        changed.append((priority,name,st.st_size))
    changed.sort()
    if not changed:
        print('Up to date',len(files),flush=True)
        return max(p.name for p in (dest/'snapshots').glob('*.json*') if '-partial' not in p.name),files
    tag=datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%S.%fZ')
    pos=0
    while pos<len(changed):
        size=0
        entries={}
        with tempfile.TemporaryDirectory(dir=state) as temp:
            pack=Path(temp)/'part.zip'
            with zipfile.ZipFile(pack,'w',allowZip64=True) as z:
                while pos<len(changed) and size<256*1024**2 and len(entries)<4000:
                    priority,name,n=changed[pos]
                    pos+=1
                    p=root/name
                    with p.open('rb') as f:
                        st=os.fstat(f.fileno())
                        data=f.read()
                        if len(data)!=st.st_size or st.st_mtime_ns!=os.fstat(f.fileno()).st_mtime_ns:raise RuntimeError('Changed during read '+name)
                    digest=hashlib.sha256(data).hexdigest()
                    z.writestr(name,data,compress_type=zipfile.ZIP_DEFLATED if p.suffix in ('.json','.jsonl','.txt','.py','.mjs') else zipfile.ZIP_STORED)
                    entries[name]=dict(sha=digest,stamp=[len(data),st.st_mtime_ns])
                    size+=len(data)
                    if priority==0 and pos<len(changed) and changed[pos][0]!=0:break
            key=f'{tag}-{pos}.zip'
            target=dest/'packs'/key
            shutil.copyfile(pack,target)
            check_pack(target,{n:v['sha'] for n,v in entries.items()})
            for name,v in entries.items():files[name]=dict(v,pack=key)
            print('Verified',key,len(entries),size,flush=True)
        # Intermediate snapshots allow recovery even if a large initial transfer is interrupted.
        if pos==len(changed) or priority==0 or not cache.exists() or (pos>=4000 and pos%5000<len(entries)):
            index=json.dumps(files,separators=(',',':')).encode()
            label=tag+('-partial' if pos<len(changed) else '')+'.json.gz'
            atomic(dest/'snapshots'/label,gzip.compress(index,compresslevel=1))
            if gzip.decompress((dest/'snapshots'/label).read_bytes())!=index:raise IOError(label)
            atomic(cache,index)
    atomic(dest/'restore.py',Path(__file__).read_bytes())
    print('Snapshot',label,len(files),sum(v['stamp'][0] for v in files.values()),flush=True)

    return label,files

def restore(snapshot,dest,prefix):
    if dest is not None:dest.mkdir(parents=True,exist_ok=False)
    groups={}
    data=snapshot.read_bytes()
    if snapshot.suffix=='.gz':data=gzip.decompress(data)
    for name,v in json.loads(data).items():
        if name.startswith(prefix):groups.setdefault(v['pack'],{})[name]=v['sha']
    if not groups:raise ValueError('Nothing matched')
    for key,entries in groups.items():check_pack(snapshot.parent.parent/'packs'/safe(key),entries,dest)
    print('Verified',sum(map(len,groups.values())),'files')

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--destination',type=Path,default=default)
    parser.add_argument('--snapshot',type=Path)
    parser.add_argument('--restore',type=Path)
    parser.add_argument('--prefix',default='')
    args=parser.parse_args()
    if args.snapshot:restore(args.snapshot,args.restore,args.prefix)
    elif args.restore or args.prefix:parser.error('Specify --snapshot')
    else:backup(args.destination)
