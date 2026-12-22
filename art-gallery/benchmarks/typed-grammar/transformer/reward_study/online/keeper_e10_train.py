"""One clean keeper experiment. No historical annotations or fitted heads."""
import numpy as np
import json,sys,hashlib,re,subprocess,gzip
from pathlib import Path
from keeper_e10_draw import d,out
from keeper_e10_render import save
from rank_solver import solve
from full_features import extract
read=lambda f:json.loads(f.read_text())
state=d/'train-state.json'
def validate(data):
    manifest=read(out/'manifest.json')
    if data['study']!='epoch10-keepers-v1' or data['study']!=manifest['study']:raise ValueError('Wrong study')
    current={r['id']:r['sha'] for r in manifest['items']}
    ids=data['viewed'];yes=data['keepers']
    if not all(type(i)==int and i in current for i in ids+yes) or len(ids)!=len(set(ids)) or len(yes)!=len(set(yes)) or not set(yes)<=set(ids):raise ValueError('Invalid image IDs')
    if [current[i] for i in ids]!=data['hashes']:raise ValueError('Image hash mismatch')
    if min(len(yes),len(ids)-len(yes))<5:raise ValueError('The grouped split needs at least five keepers and five passes.')
    return np.array(ids),np.isin(ids,yes).astype(float)
def families(ids):
    seq=[]
    batches={}
    for n in ids:
        if n//64 not in batches:
            batches[n//64]=json.loads(gzip.decompress((d/f'{n//64}.json.gz').read_bytes()))['rows']
        seq.append(batches[n//64][n%64]['ids'])
    return sequence_families(seq)

def sequence_families(seq):
    codes=json.loads(subprocess.check_output(['node','online/trend_decode.mjs'],input=json.dumps(seq).encode()))
    # Identical live operation order and wiring stay together, regardless of parameters.
    def topology(code):
        return tuple((l.split('=')[1].split('(')[0],tuple(re.findall(r'@(\d+)',l))) for l in code.splitlines()[:-1])
    return np.unique([repr(topology(c)) for c in codes],return_inverse=True)[1]
def split(fam,y):
    rng=np.random.default_rng(100163)
    groups=np.unique(fam)
    positive=np.unique(fam[y==1])
    negative=np.setdiff1d(groups,positive)
    if min(len(positive),len(negative))<5:raise ValueError('Need more independent artwork families')
    folds=np.zeros(len(y),int)
    for group in (positive,negative):
        for i,k in enumerate(rng.permutation(group)):folds[fam==k]=i%5
    return folds
def features(ids,data):
    parts=[]
    for n in range(0,len(ids),192):
        path=d/'features'/str(n)
        path.mkdir(parents=True,exist_ok=True)
        keys=[str(i) for i in ids[n:n+192]]
        hashes=data['hashes'][n:n+192]
        both=[]
        for kind,file in [('TIPS','full_features.npz'),('SigLIP2','sig.npz')]:
            save(state,dict(status='running',message=f'{kind} · images {n+1}–{n+len(keys)} of {len(ids)}'))
            if not (path/file).exists():extract(path,out,keys,kind)
            z=np.load(path/file)
            assert list(z['keys'])==keys and list(z['hashes'])==hashes
            both.append(z['x'])
        parts.append(np.hstack(both))
    return np.vstack(parts).astype(float)/np.sqrt(2)
def fit(x,y,mask,reg):
    center=x[mask].mean(0)
    mat=np.c_[x[mask]-center,np.full(mask.sum(),.1)]
    w=solve(mat,y[mask],np.ones(mask.sum()),np.r_[np.full(x.shape[1],reg),0])
    return w[:-1],float(w[-1]*.1-center@w[:-1])
def metrics(y,s):
    diff=s[y==1,None]-s[y==0]
    seq=y[np.argsort(-s,kind='stable')]
    n=max(1,round(len(y)/10))
    return dict(count=len(y),yes=int(y.sum()),auc=float(((diff>0)+.5*(diff==0)).mean()),
        ap=float((seq.cumsum()/np.arange(1,len(y)+1))[seq==1].mean()),top=int(seq[:n].sum()),topN=n,
        loss=float(np.mean(np.logaddexp(0,s)-y*s)))
def experiment(x,y,fold):
    train=fold!=0
    cv=[]
    for reg in [.003125,.0125,.05,.2,.8,3.2]:
        pred=np.zeros(len(y))
        for j in range(1,5):
            w,b=fit(x,y,train&(fold!=j),reg)
            pred[fold==j]=x[fold==j]@w+b
        cv.append(dict(reg=reg,**metrics(y[train],pred[train])))
    reg=min(cv,key=lambda m:m['loss'])['reg']
    w,b=fit(x,y,train,reg)
    scores=x@w+b
    result=dict(reg=reg,cv=cv,training=metrics(y[train],scores[train]),test=metrics(y[~train],scores[~train]))
    p=y[train].mean()
    result['constantLoss']=float(-np.mean(y[~train]*np.log(p)+(1-y[~train])*np.log(1-p)))
    return w,b,scores,result
def main(file):
    data=read(file)
    ids,y=validate(data)
    for n,h in zip(ids,data['hashes'],strict=True):
        assert hashlib.sha256((out/f'{n}.webp').read_bytes()).hexdigest()==h
    fam=families(ids)
    fold=split(fam,y)
    assert not set(fam[fold==0])&set(fam[fold!=0])
    np.savez(d/'split.npz',ids=ids,labels=y,fold=fold,family=fam)
    x=features(ids,data)
    save(state,dict(status='running',message='Fitting the classifier and checking the holdout'))
    w,b,s,result=experiment(x,y,fold)
    np.savez(d/'keeper.npz',weight=w,bias=b,ids=ids,scores=s,fold=fold)
    result['held']=[dict(id=int(ids[j]),keep=bool(y[j]),score=float(s[j])) for j in np.argsort(-s) if fold[j]==0]
    save(out/'results.json',result)
    save(state,dict(status='done',message='Evaluation ready'))
if __name__=='__main__':main(Path(sys.argv[1]))
