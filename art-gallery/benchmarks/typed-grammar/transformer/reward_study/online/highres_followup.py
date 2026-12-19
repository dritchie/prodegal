"""Matched follow-up. The 80 new sets are primary, the pilot remains separate."""
from judge_packets import root,base,read,data,test
from pathlib import Path
import json,re,numpy as np

folder=Path('online/highres80')
dest=root/'highres80'
dest.mkdir(exist_ok=True)
prior=read(root/'judge1775/data.json')
pilot=read(root/'highres1775/data.json')
rows=[r for n in test for r in data(n,'results')]
assert rows==prior['rows'] and rows[80:]==pilot['rows']
tips=np.array(prior['metrics'][0]['scores'])
def load_new(j):
    f=folder/f'r{j}.txt'
    if f.exists():codes=f.read_text().split()
    else:
        codes=[]
        for start in range(0,80,20):
            part=Path(f'/tmp/j80-{j}-{start}.txt').read_text().split()
            assert len(part)==20,(j,start,len(part))
            codes.extend(part)
    assert len(codes)==80 and all(re.fullmatch('[ABCD]{2}[REX][KN]',q) and q[0]!=q[1] for q in codes)
    if not f.exists():f.write_text('\n'.join(codes)+'\n')
    old=(Path('online/highres1775')/f'r{j}.txt').read_text().split()
    z=np.zeros((120,4),int);k=np.zeros(120,bool);reason=np.empty(120,'U6')
    streams=[iter(codes),iter(old)]
    for i,order in read(base/f'key{j}.json'):
        q=next(streams[int(i>=80)])
        z[i,order['ABCD'.index(q[0])]]=1
        z[i,order['ABCD'.index(q[1])]]=-1
        reason[i]={'R':'rank','E':'equal','X':'reject'}[q[2]]
        k[i]=q[3]=='K' and q[2]=='R'
    assert (abs(z).sum(1)==2).all()
    return z,reason,k
def original(j):
    m=prior['metrics'][11+j]
    assert m['name'].endswith(str(j+1))
    return m['scores'],m['reasons'],m['keepers']
a,b=np.triu_indices(4,1)
def vote(s):return np.sign(s[...,a]-s[...,b])
def top(s):
    w=s==s.max(1,keepdims=True)
    return w/w.sum(1,keepdims=True)
truth=np.zeros((120,4))
rank=np.array([not r['reason'] for r in rows])
keeper=np.array([bool(r['keep']) for r in rows])
for i in np.flatnonzero(rank):
    r=rows[i]
    truth[i,r['images'].index(r['best'])]=1
    truth[i,r['images'].index(r['worst'])]=-1
y=vote(truth)
def rates(s):
    credit=((1+vote(s)*y)/2)*(y!=0)
    first=(top(s)*(truth==1)).sum(1)
    last=(top(-s)*(truth==-1)).sum(1)
    return np.stack([credit.sum(1)/5,first,last],1)
def ci(d):
    rng=np.random.default_rng(1812)
    ids=rng.integers(len(d),size=(20000,len(d)))
    return np.quantile(d[ids].mean(1),[.025,.975],axis=0).T.tolist()
def panel(loader):
    z,r,k=map(np.array,zip(*(loader(j) for j in range(3))))
    reason=np.where((r=='equal').sum(0)>=2,'equal',np.where((r=='reject').sum(0)>=2,'reject','rank'))
    keep=(k.sum(0)>=2)&(reason=='rank')
    gate=(abs(vote(z).sum(0))==3)&np.all(r=='rank',0)[:,None]
    return z.sum(0),reason,keep,gate,z
lo=panel(original)
hi=panel(load_new)
for m,p in [('e',lo),('r',hi)]:
    assert np.array_equal(p[0][80:],pilot[m]['scores'])
    assert np.allclose(rates(p[0])[80:][rank[80:]].mean(0),pilot[m]['rates'])
def summarize(start,end):
    use=(np.arange(120)>=start)&(np.arange(120)<end)
    ranked=rank&use
    def stats(s,reason,k,gate,individual):
        known=gate&(y!=0)&use[:,None]
        good=vote(s)==y
        tipsright=vote(tips)==y
        return dict(rates=rates(s)[ranked].mean(0).tolist(),
            individual=[rates(q)[ranked].mean(0).tolist() for q in individual],
            calls=int(gate[use].sum()),scored=int(known.sum()),correct=int((good&known).sum()),
            tips=int((tipsright&known).sum()),fix=int((known&good&~tipsright).sum()),
            harm=int((known&~good&tipsright).sum()),abstain=int(gate[use&~rank].sum()),
            decisions=[sum(bool(active and label==(row['reason'] or 'rank')==target) for row,label,active in zip(rows,reason,use)) for target in ['rank','equal','reject']],
            kept=int((k&use).sum()),keepSets=int((k&keeper&use).sum()),exact=float((rates(s)[:,1]*k*keeper*use).sum()))
    both=lo[3]&hi[3]&ranked[:,None]&(y!=0)
    d=(rates(hi[0])-rates(lo[0]))[ranked]
    return dict(start=start,end=end,n=int(ranked.sum()),e=stats(*lo),r=stats(*hi),tips=rates(tips)[ranked].mean(0).tolist(),
                ci=ci(d),vsTips=ci((rates(hi[0])-rates(tips))[ranked]),better=int((d[:,0]>0).sum()),worse=int((d[:,0]<0).sum()),
                common=int(both.sum()),hits=[int(((vote(p[0])==y)&both).sum()) for p in [lo,hi]])
out=dict(rows=rows,tips=tips.tolist(),e=[q.tolist() for q in lo[:3]],r=[q.tolist() for q in hi[:3]])
for key,l,h in [('repeat',0,80),('all',0,120),('first',0,40),('second',40,80),('pilot',80,120)]:
    q=out[key]=summarize(l,h)
    print(key,q['n'],*[np.round(v,3) for v in (q['e']['rates'],q['r']['rates'],q['tips'],q['ci'][0])],q['common'],q['hits'])
    if key in ['repeat','all']:print(q['r'])
(dest/'data.json').write_text(json.dumps(out,allow_nan=False))
