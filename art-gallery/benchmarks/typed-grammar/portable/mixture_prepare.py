"""Encode accepted shards in parallel, preserving the numerical pilot holdouts."""
from number_data import *
import time,fcntl,shutil,array
from concurrent.futures import ProcessPoolExecutor
root=Path('training/mixture-v1')
cache=Path('scratch/mixture-v1')
src=Path('filter192')
def status(phase,**kw):
    save(root/'progress.json',dict(phase=phase,time=time.time(),**kw))
    print(phase,kw,flush=True)

def encode(j):
    path=src/f'part-{j:04d}.json'
    data=path.with_suffix('.jsonl.gz').read_bytes()
    meta=json.loads(path.read_bytes())
    digest=hashlib.sha256(data).hexdigest()
    assert digest==meta['sha256']
    target=cache/(digest+'.gz')
    if not target.exists():
        tmp=target.with_suffix('.tmp')
        with gzip.open(tmp,'wt',compresslevel=1) as f, subprocess.Popen(['node',here/'numbers.mjs'],text=True,stdin=-1,stdout=-1) as js:
            for line in gzip.decompress(data).splitlines():
                r=json.loads(line)
                js.stdin.write(json.dumps(dict(graph=r['graph'],verify=True))+'\n')
                js.stdin.flush()
                seq=js.stdout.readline()
                if not seq:raise RuntimeError((j,r['id']))
                f.write('[%d,%d,%s]\n'%(r['target'] is not None,r['id'],seq.strip()))
            js.stdin.close()
            assert js.wait()==0
        tmp.replace(target)
    return target

def prepare():
    m=json.loads((src/'manifest.json').read_bytes())
    assert m['kept']==1000000 and m['size']==192
    cache.mkdir(parents=True,exist_ok=True)
    paths=[]
    status('Encoding',done=0,total=m['shards'])
    with ProcessPoolExecutor(12) as pool:
        for path in pool.map(encode,range(m['shards'])):
            paths.append(path)
            if len(paths)%10==0:status('Encoding',done=len(paths),total=m['shards'])
    pilot={i:s for s,i,*_ in json.loads(Path('training/numbers/index.json').read_bytes())}
    strata=[[],[]]
    for path in paths:
        for line in gzip.open(path):
            t,i,_=line[1:].split(b',',2)
            strata[int(t)].append(int(i))
    assert list(map(len,strata))==[950000,50000]
    assert len(set(strata[0]+strata[1]))==1000000
    rng=random.Random(49381)
    split=pilot.copy()
    for group in strata:
        new=[i for i in group if i not in pilot]
        rng.shuffle(new)
        for s in [1,2]:
            for _ in range(len(group)//200-sum(pilot.get(i)==s for i in group)):
                split[new.pop()]=s
    vals=collections.defaultdict(lambda:array.array('d'))
    bounds={};tokens=set()
    raw=cache/'raw.gz'
    with gzip.open(raw,'wb',compresslevel=1) as f:
        for j,path in enumerate(paths):
            if j%50==0:status('Fitting training scales',done=j,total=len(paths))
            for line in gzip.open(path):
                _,i,a=json.loads(line)
                s=split.get(i,0)
                if not s:
                    for t in a:
                        if isinstance(t,str):tokens.add(t)
                        else:
                            k,x,l,h,_=t
                            assert bounds.setdefault(k,(l,h))==(l,h),k
                            vals[k].append(x)
                f.write(b'['+str(s).encode()+line[2:])
    vocab=['pad','bos','real','unknown']+['byte/'+str(i) for i in range(256)]+sorted(t for t in tokens if not t.startswith('byte/'))
    keys=sorted(vals)
    stats=[]
    for k in keys:
        a,b,c=np.quantile(vals[k],[.05,.5,.95])
        stats.append([*bounds[k],float(b),max(float(c-a)/2,abs(b)*.01,1e-6)])
    save(root/'schema.json',dict(vocab=vocab,keys=keys,stats=stats))
    del vals
    status('Writing training arrays')
    write_arrays(raw,root,vocab,keys,stats,compact=True)
    idx=np.asarray(json.loads((root/'index.json').read_bytes()))
    assert np.bincount(idx[:,0]).tolist()==[990000,5000,5000]
    save(root/'ready.json',dict(count=len(idx),tokens=int(idx[:,5].sum())))
    status('Prepared')
if __name__=='__main__':
    root.mkdir(parents=True,exist_ok=True)
    with (root/'prepare.lock').open('a') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX)
        if not (root/'ready.json').exists():prepare()
