"""One shared split. Numeric scales and the vocabulary are fitted on training only."""
import gzip,json,hashlib,subprocess,random,collections,sys,os
from pathlib import Path
import numpy as np
here=Path(__file__).resolve().parent
def save(path,obj):
    tmp=path.with_suffix(path.suffix+'.tmp')
    tmp.write_text(json.dumps(obj,separators=(',',':'),allow_nan=False));tmp.replace(path)
def records(src,n):
    meta=json.loads((src/'manifest.json').read_text())
    if n==50000:assert meta['kept']==1000000 and meta['size']==192
    # Reservoir by stratum, using accepted IDs only.
    rng=random.Random(49381)
    strata=[[],[]]
    for j in range(meta['shards']):
        path=src/f'part-{j:04d}.json'
        rep=json.loads(path.read_text())
        if j<1000:
            skip={x[0] for x in rep['errors']+rep['discarded']}
            ids=[i for i in range(j*1000,j*1000+1000) if i not in skip]
            assert len(ids)==rep['kept']
            strata[int(j>=950)].extend((j,i) for i in ids)
        else:
            for line in gzip.open(path.with_suffix('.jsonl.gz')):
                r=json.loads(line);strata[int(r['target'] is not None)].append((j,r['id']))
    if n==50000:assert list(map(len,strata))==[950000,50000]
    chosen={}
    for group,size in zip(strata,[n-n//20,n//20] if strata[1] else [n,0]):
        for k,(j,i) in enumerate(rng.sample(group,size)):
            chosen.setdefault(j,{})[i]=0 if k<size*.9 else 1 if k<size*.95 else 2
    for j,ids in sorted(chosen.items()):
        path=src/f'part-{j:04d}.json'
        data=path.with_suffix('.jsonl.gz').read_bytes()
        assert hashlib.sha256(data).hexdigest()==json.loads(path.read_text())['sha256']
        for line in gzip.decompress(data).splitlines():
            i=int(line.split(b',',1)[0].split(b':')[1])
            if i in ids:yield ids[i],json.loads(line)

def prepare(src,out,n):
    out.mkdir(parents=True,exist_ok=True)
    vals=collections.defaultdict(list);bounds={};tokens=set()
    raw=out/'raw.gz'
    with subprocess.Popen(['node',here/'numbers.mjs'],text=True,stdin=-1,stdout=-1) as js,gzip.open(raw,'wt',compresslevel=1) as f:
        for j,(split,r) in enumerate(records(src,n)):
            js.stdin.write(json.dumps(dict(graph=r['graph'],verify=True))+'\n');js.stdin.flush()
            a=json.loads(js.stdout.readline())
            if not split:
                for t in a:
                    if isinstance(t,str):tokens.add(t)
                    else:
                        k,x,l,h,_=t;bounds[k]=(l,h);vals[k].append(x)
            f.write(json.dumps([split,r['id'],a],separators=(',',':'))+'\n')
            if j%5000==0:print('encoded',j,flush=True)
        js.stdin.close()
    assert j+1==n
    vocab=['pad','bos','real','unknown']+['byte/'+str(i) for i in range(256)]+sorted(t for t in tokens if not t.startswith('byte/'))
    keys=sorted(vals)
    stats=[]
    for k in keys:
        l,h=bounds[k];a,b,c=np.quantile(vals[k],[.05,.5,.95])
        s=max(float(c-a)/2,abs(b)*.01,1e-6)
        stats.append([l,h,float(b),s])
    save(out/'schema.json',dict(vocab=vocab,keys=keys,stats=stats))
    write_arrays(raw,out,vocab,keys,stats)

def transform(x,c,s):
    z=x-c
    return z/(float(s)+abs(z))
def unit(x,stat):
    l,h,c,s=stat
    if l==h:return .5
    a,b=transform(l,c,s),transform(h,c,s)
    return max(0.,min(1.,(transform(x,c,s)-a)/(b-a)))
def physical(u,stat):
    l,h,c,s=stat
    a,b=transform(l,c,s),transform(h,c,s)
    z=max(-1+1e-12,min(1-1e-12,a+u*(b-a)))
    return min(h,max(l,c+s*z/(1-abs(z))))
def write_arrays(raw,out,vocab,keys,stats,compact=False):
    ids={s:i for i,s in enumerate(vocab)};fields={s:i for i,s in enumerate(keys)}
    index=[];p=q=unknown=0
    with open(os.devnull if compact else out/'byte.bin','wb') as f,(out/'short.bin').open('wb') as g,(out/'values.bin').open('wb') as h:
        for line in gzip.open(raw,'rt'):
            split,i,a=json.loads(line)
            x=[1];y=[1];z=[0.]
            for t in a:
                if isinstance(t,str):
                    v=ids.get(t,3);unknown+=int(v==3);x.append(v);y.append(v);z.append(0.)
                else:
                    key,value,lo,hi,b=t
                    x.extend(j+4 for j in b)
                    y.append(2)
                    if key not in fields:unknown+=1;z.append(.5)
                    else:z.append(unit(value,stats[fields[key]]))
            index.append([split,i,p,len(x),q,len(y)])
            f.write(np.asarray(x,'<i4').tobytes());g.write(np.asarray(y,'<i4').tobytes());h.write(np.asarray(z,'<f4').tobytes())
            p+=len(x);q+=len(y)
    if compact and unknown:raise ValueError(f'{unknown} unknown fields or tokens')
    save(out/'index.json',index)
    print('sequences',len(index),'lengths',p,q,'unknown',unknown,flush=True)
if __name__=='__main__':prepare(Path('filter192'),Path('training/numbers'),50000)
