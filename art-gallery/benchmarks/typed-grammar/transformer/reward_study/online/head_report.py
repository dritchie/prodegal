from headstudy import *
from collections import Counter
web=Path('../../../../dist/graph-training/rloo/headstudy750')
web.mkdir(exist_ok=True)
def load(*args):
    return {k:m for name in args for k,m in np.load(D/(name+'.npz')).items()}
oof=load('oof','controls')
future=load('future','future_controls')
s=Z['spread']
ix=(Y==1)&(s[A]>0)&(s[B]>0)&(np.minimum(s[A],s[B])<=.5)&(np.maximum(s[A],s[B])>=.8)
lo=ix&(s[A]<=.5);hi=ix&~lo
assert lo.sum()==14 and hi.sum()==47
strict=Y==1
boot=np.random.default_rng(99).integers(len(Q),size=(20000,len(Q)))
def stats(m,k):
    l=loss(m,Q);delta=l-loss(oof['Linear'],Q)
    f=future[k]
    y=Y[108:]
    row=dict(loss=float(l.mean()),hits=int((m[strict]>0).sum()),low=int((m[lo]>0).sum()),high=int((m[hi]>0).sum()),
        futureLoss=float(loss(f,Q[108:]).mean()),futureHits=int((f[y==1]>0).sum()),
        ci=np.quantile(delta[boot].mean(1),[.025,.975]).tolist(),
        tie=float(np.abs(np.tanh(m[Y==.5]/2)).mean()/2),
        gain=int(((m>0)&(oof['Linear']<=0)&strict).sum()),lost=int(((m<=0)&(oof['Linear']>0)&strict).sum()))
    print(k,round(row['loss'],4),row['hits'],row['low'],row['high'],round(row['futureLoss'],4),row['futureHits'],np.round(row['ci'],4))
    return row
tables={k:stats(m,k) for k,m in oof.items()}
pairs=[]
for i,j in zip(*np.where(ix)):
    a,b=A[i,j],B[i,j]
    left,right=sorted([a,b],key=lambda t:s[t])
    pairs.append(dict(group=int(a//4),files=['/'.join(Path(Z['paths'][k]).parts[-3:]) for k in (left,right)],
        spread=s[[left,right]].tolist(),human=int(left!=a),
        choices={k:int((left!=a)^(m[i,j]<0)) for k,m in oof.items()}))
assert np.allclose(oof['Linear']>0,oof['Calibrated']>0)
(web/'data.json').write_text(json.dumps(dict(models=tables,pairs=pairs),allow_nan=False))
