"""Use development predictions to choose average bottom-decile keeper rank
subject to at most .005 worse log loss and .01 lower average precision."""
from grammar_robust import *
import json
out=D.parents[5]/'dist/graph-training/rloo/keeper-e10'
models=['linear']+sorted(p.stem[:-2] for p in R.glob('*-1.npz') if not p.name.startswith(('cluster','linear')))
flat=np.load(D/'flat.npy')[:,1]
sparse=flat>=np.quantile(flat,.6)
peers=np.load(D/'neighbors.npy')
rare=y[peers].sum(1)<=1
def collect(name,folds):
    s=np.zeros(len(y));r=s.copy()
    for j in folds:
        a=np.load(R/f'{name}-{j}.npz')['s']
        s[f==j]=a
        r[f==j]=(a.argsort().argsort()+.5)/len(a)
    return s,r

def stats(a,s,r,base):
    i=a&(y==1)
    seq=y[a][(-s[a]).argsort()]
    keep=np.sort(r[i])
    return dict(loss=float(np.mean(np.logaddexp(0,s[a])-s[a]*y[a])),ap=float(np.mean((seq.cumsum()/np.arange(1,len(seq)+1))[seq==1])),
        tail=float(keep[:round(.1*i.sum())].mean()),bottom=int(sum(keep<.5)),top=int(sum(keep>=.9)),
        sparse=int(sum(i&sparse&(r<.5))),rare=int(sum(i&rare&(r<.5))),
        rescued=int(sum(i&(base<.5)&(r>=.5))),lost=int(sum(i&(base>=.5)&(r<.5))),
        low=int(sum(i&(sigmoid(s)<.02))),expected=float(sigmoid(s[a]).sum()))
def neighbor_pairs():
    pairs=[]
    for j in range(5):
        pos=np.flatnonzero((f==j)&(y==1))
        neg=np.flatnonzero((f==j)&(y==0))
        close=neg[(x[pos]@x[neg].T).argsort(axis=1)[:,-25:]]
        pairs.extend(zip(pos,close))
    return pairs

def run():
    pairs=neighbor_pairs()
    dev=[1,2,3,4]
    br=collect('linear',dev)[1]
    cv={m:stats(f!=0,*collect(m,dev),br) for m in models}
    base=cv['linear']
    chosen=['linear']
    for prefix in ['pair','dro','positive','both']:
        pool=[m for m in models if m.startswith(prefix)]
        viable=[m for m in pool if cv[m]['ap']>=base['ap']-.01 and cv[m]['loss']<=base['loss']+.005]
        best=max(viable or pool,key=lambda m:cv[m]['tail'])
        print(prefix,len(viable),'eligible',best,'unrestricted',max(pool,key=lambda m:cv[m]['tail']))
        chosen.append(best)
    result=dict(chosen=chosen,cv=cv,sets={})
    for label,folds in [('Development',dev),('Holdout',[0]),('All',dev+[0])]:
        a=np.isin(f,folds)
        br=collect('linear',folds)[1]
        scores={};metrics={}
        for m in chosen:
            s,r=collect(m,folds)
            t=stats(a,s,r,br)
            t['local']=float(np.mean([s[i]>s[g] for i,g in pairs if a[i]]))
            metrics[m]=t
            print(label,m,*(round(t[k],4) for k in ('tail','bottom','rescued','lost','top','ap','loss','low','sparse','rare','expected')))
            scores[m]=r
        result['sets'][label]=dict(metrics=metrics,n=int(a.sum()),yes=int(y[a].sum()))
    i=np.flatnonzero(y)
    result['rows']=[dict(id=int(ids[j]),held=bool(f[j]==0),rank=[round(float(scores[m][j]),6) for m in chosen]) for j in i]
    (out/'grammar-robust.json').write_text(json.dumps(result))
if __name__=='__main__':run()
