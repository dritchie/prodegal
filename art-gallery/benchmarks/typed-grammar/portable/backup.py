"""Keep one incremental research snapshot. Only publish a manifest after read-back."""
import re, argparse, datetime, fcntl, gzip, hashlib, json, os, shutil, tempfile, time, zipfile
from pathlib import Path

here=Path(__file__).resolve().parent
root=(here/'../../../..').resolve()
state=here/'state'
dropbox=Path.home()/'Brown Dropbox/Daniel Ritchie'
default=dropbox/'Prodegal research backups'
bench=root/'art-gallery/benchmarks'
grammar=bench/'typed-grammar'
dist=root/'art-gallery/dist'

study=grammar/'transformer/reward_study'
training=dist/'graph-training'
titles=bench/'title-lora'
code={'.sh','.py','.mjs','.md','.cu','.cpp','.h','.cuh'}
data_types={'.npz','.pt','.pth','.safetensors','.json','.jsonl','.gz','.zip','.bin',
            '.npy','.idx','.csv','.txt','.yaml','.yml','.toml','.model','.onnx','.sha256'}

def committed_sources():
    # Compare with HEAD, including staged edits and scripts outside the index.
    import subprocess
    records=subprocess.check_output(['git','ls-tree','-rz','HEAD','--',
        'art-gallery/benchmarks/typed-grammar','art-gallery/benchmarks/title-lora',
        'art-gallery/dist/graph-training','art-gallery/dist/graph-model'],cwd=root)
    return {meta.split()[2].decode() for entry in records.split(b'\0') if entry
            for meta,path in [entry.split(b'\t',1)] if meta.split()[1]==b'blob'}

def research_file(p,committed):
    name=p.name
    ext=p.suffix.lower()
    if name.startswith('.'):return False
    if ext not in data_types and ext not in code:return False
    if p.is_symlink():return False
    if ext in code:
        content=p.read_bytes()
        blob=b'blob '+str(len(content)).encode()+b'\0'+content
        return hashlib.sha1(blob).hexdigest() not in committed
    if name in {'gpu-source.tar.gz','source.tar.gz','backup-status.json'}:return False
    if training in p.parents:
        # The paired JSON is the replayable graph. TXT is a pretty-print.
        if ext=='.txt' and re.fullmatch(r'\d+-\d+\.txt',name) and p.with_suffix('.json').is_file():return False
        if name in {'counts.json','status.json'}:return False
    if study in p.parents:
        if p.parent.name=='grammar_bench' and re.fullmatch(r'\d{3}\.npz',name):return False
        # Encoder inputs resized from rendered graphs, not dataset archives.
        if ext=='.zip' and (name in {'paired.zip','input.zip','inputs.zip','round00.zip'}
                or (name[:-4].isdigit() and re.fullmatch(r'grammar_(bench|active\d*)',p.parent.name))):
            return False
        if re.fullmatch(r'(full_)?features(-\d+)?\.npz',name):return False
        if name in {'neighbors.npy','probe_scores.npz','predictions.npz','summary.txt'}:return False
    if titles in p.parents and (name in {'long.tar.gz','4k-duplicates.json','evaluation.json'}
            or name.endswith('-eval.json')):return False
    return True

def sources():
    committed=committed_sources()
    for folder in [study,training,dist/'graph-model/assets',here/'runtime',titles/'work',titles/'dpo']:
        if not folder.exists():continue
        for base,dirs,names in os.walk(folder,onerror=raise_walk_error):
            dirs[:]=[d for d in dirs if d not in {'__pycache__','.venv','node_modules','mock','.git'}]
            for name in names:
                p=Path(base)/name
                if research_file(p,committed):yield p
    for folder in [grammar/'language',here,grammar/'renderer',grammar/'transformer']:
        for p in folder.iterdir():
            if p.suffix in code and research_file(p,committed):yield p
    for p in (dist/'models').rglob('*.onnx'):yield p
    for p in state.glob('*votes*.json'):yield p
    for p in [grammar/'transformer/study_selection.json',titles/'split.json',
              titles/'corpus4k/split.json',titles/'corpus4k/fixes.json',titles/'themes/themes.json',
              titles/'expanded/additions.json',titles/'expanded/provenance.json',
              *(titles/'expanded').glob('author-*.json')]:
        if p.is_file():yield p

def raise_walk_error(error):
    raise error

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
    if dest==default:
        account=json.loads((Path.home()/'.dropbox/info.json').read_bytes()).get('business',{})
        if account.get('path')!=str(dropbox) or not dropbox.is_dir():
            raise RuntimeError('Brown Dropbox is unavailable')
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

tag_pattern=r'\d{8}T\d{6}\.\d{6}Z'

def completed(dest):
    return sorted(p for p in (dest/'snapshots').iterdir()
                  if re.fullmatch(tag_pattern+r'\.json(?:\.gz)?',p.name))

def retain_latest(dest,label,files):
    snapshots=dest/'snapshots'
    packs=dest/'packs'
    if not files or completed(dest)[-1].name!=label:
        raise RuntimeError('No unique latest backup to retain')
    data=(snapshots/label).read_bytes()
    if json.loads(gzip.decompress(data) if label.endswith('.gz') else data)!=files:
        raise RuntimeError('Backup index mismatch')
    keep={v['pack'] for v in files.values()}
    for key in keep:
        if not (packs/safe(key)).is_file():raise FileNotFoundError(key)
    for folder,pattern,wanted in [
        (snapshots,r'(-partial)?\.json(?:\.gz)?',{label}),
        (packs,r'-\d+(-clean)?\.zip',keep)]:
        for path in folder.iterdir():
            if path.name not in wanted and re.fullmatch(tag_pattern+pattern,path.name):
                path.unlink()

def snapshot_files(dest):
    dest.mkdir(parents=True,exist_ok=True)
    (dest/'packs').mkdir(exist_ok=True)
    (dest/'snapshots').mkdir(exist_ok=True)
    cache=state/('index-'+hashlib.sha256(str(dest.resolve()).encode()).hexdigest()[:12]+'.json')
    # Only the old append-only index can contain partially used packs.
    previous=cache
    cache=cache.with_suffix('.single.json')
    source=cache if cache.exists() else previous
    files=json.loads(source.read_bytes()) if source.exists() else {}
    existing={p.name for p in (dest/'packs').glob('*.zip')}
    live=set()
    changed=[]
    for p in sources():
        if p.is_symlink() or not p.is_file():continue
        name=str(p.relative_to(root))
        live.add(name)
        st=p.stat()
        prev=files.get(name,{})
        if prev.get('stamp')==[st.st_size,st.st_mtime_ns] and prev.get('pack') in existing:continue
        priority=0 if 'vote' in p.name or p.name in ('keeper.npz','source.tar.gz','manifest.json') else 2 if p.suffix in ('.webp','.onnx') else 1
        # Isolate rolling checkpoints so each update leaves static packs alone.
        if p.name=='latest.pt' and 'scratch' in p.parts and 'mirrors' in p.parts:priority=-1
        changed.append((priority,name,st.st_size))
    if not live:raise RuntimeError('Empty source set')
    # Repack surviving members separately from the files that churn.
    removed=files.keys()-live
    dirty={files[n]['pack'] for n in removed | {n for _,n,_ in changed if n in files}}
    if source==previous:
        legacy={}
        for n,v in files.items():
            key=v['pack']
            if key in existing and not key.endswith('-clean.zip') and key not in dirty:
                legacy.setdefault(key,set()).add(n)
        for key,names in legacy.items():
            with zipfile.ZipFile(dest/'packs'/key) as z:
                if set(z.namelist())!=names:dirty.add(key)
    for n in removed:del files[n]
    updating={n for _,n,_ in changed}
    for n,v in files.items():
        if v['pack'] in dirty and n not in updating:
            changed.append((3,n,v['stamp'][0]))
    # Checkpoints must not treat stale members of a shared pack as current.
    for _,n,_ in changed:files.pop(n,None)
    changed.sort()
    if not changed and not removed and completed(dest):
        latest=completed(dest)[-1]
        data=latest.read_bytes()
        if json.loads(gzip.decompress(data) if latest.suffix=='.gz' else data)==files:
            if source==previous:atomic(cache,data if latest.suffix!='.gz' else gzip.decompress(data))
            retain_latest(dest,latest.name,files)
            print('Up to date',len(files),flush=True)
            return latest.name,files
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
                    if pos<len(changed) and changed[pos][0]!=priority:break
            key=f'{tag}-{pos}-clean.zip'
            target=dest/'packs'/key
            shutil.copyfile(pack,target)
            check_pack(target,{n:v['sha'] for n,v in entries.items()})
            for name,v in entries.items():files[name]=dict(v,pack=key)
            print('Verified',key,len(entries),size,flush=True)
        # Intermediate snapshots allow recovery even if a large initial transfer is interrupted.
        if pos<len(changed) and (priority==0 or not cache.exists() or pos%5000<len(entries)):
            index=json.dumps(files,separators=(',',':')).encode()
            partial=dest/'snapshots'/(tag+'-partial.json.gz')
            atomic(partial,gzip.compress(index,compresslevel=1))
            if gzip.decompress(partial.read_bytes())!=index:raise IOError(partial)
            atomic(cache,index)
    label=tag+'.json.gz'
    index=json.dumps(files,separators=(',',':')).encode()
    atomic(dest/'snapshots'/label,gzip.compress(index,compresslevel=1))
    if gzip.decompress((dest/'snapshots'/label).read_bytes())!=index:raise IOError(label)
    atomic(cache,index)
    retain_latest(dest,label,files)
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
