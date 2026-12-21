"""Evaluate the frozen fit without changing its training or test assignments."""
import numpy as np
from PIL import Image
from keeper_e10_train import d,out,read,metrics,solve

def curves(x,y,fold,reg):
    paths=[]
    for j in range(1,5):
        tr=(fold!=0)&(fold!=j)
        val=fold==j
        z=np.c_[x-x[tr].mean(0),np.full(len(y),.1)]
        path=[]
        def record(i,w):
            logits=z@w
            losses=np.logaddexp(0,logits)-y*logits
            path.append([losses[tr].mean(),losses[val].mean()])
        solve(z[tr],y[tr],np.ones(tr.sum()),np.r_[np.full(x.shape[1],reg),0],observe=record)
        paths.append(np.array(path))
    n=max(map(len,paths))
    avg=np.mean([np.pad(p,((0,n-len(p)),(0,0)),mode='edge') for p in paths],axis=0)
    best=avg[:,1].argmin()
    print('inner folds, minimum validation and converged',best,avg[best],n-1,avg[-1])

def bootstrap(y,s,fam):
    rng=np.random.default_rng(100164)
    _,inv=np.unique(fam,return_inverse=True)
    groups=[np.flatnonzero(inv==i) for i in range(inv.max()+1)]
    rows=[]
    for _ in range(3000):
        pick=np.concatenate([groups[i] for i in rng.integers(len(groups),size=len(groups))])
        if 0<y[pick].sum()<len(pick):
            m=metrics(y[pick],s[pick])
            rows.append([m['auc'],m['ap'],m['top']/m['topN'],m['top']/m['topN']/y[pick].mean()])
    print('family bootstrap, 95% intervals for AUC, AP, precision@10%, lift',np.percentile(rows,[2.5,97.5],axis=0))

def main():
    split=np.load(d/'split.npz')
    fit=np.load(d/'keeper.npz')
    r=read(out/'results.json')
    ids,y,fold,fam=(split[k] for k in ('ids','labels','fold','family'))
    test=fold==0
    assert not set(fam[test])&set(fam[~test])
    assert np.array_equal(ids,fit['ids'])
    assert np.array_equal(fold,fit['fold'])
    x=np.vstack([np.hstack([np.load(d/'features'/str(n)/file)['x'] for file in ('full_features.npz','sig.npz')]) for n in range(0,len(ids),192)]).astype(float)/np.sqrt(2)
    s=x@fit['weight']+fit['bias']
    np.testing.assert_allclose(s,fit['scores'])
    assert metrics(y[test],s[test])==r['test']
    print({k:v for k,v in r.items() if k not in ('held','cv')})
    print('inner validation',[(a['reg'],round(a['loss'],5),round(a['auc'],3)) for a in r['cv']])
    order=np.flatnonzero(test)[np.argsort(-s[test])]
    for n in [10,25,50,r['test']['topN'],len(order)]:
        ix=order[:n]
        print(n,int(y[ix].sum()),'predicted',round((1/(1+np.exp(-s[ix]))).sum(),2))
    for quarter in np.array_split(np.arange(len(ids)),4):
        ix=quarter[test[quarter]]
        print("quarter",len(ix),int(y[ix].sum()),round((1/(1+np.exp(-s[ix]))).sum(),2),round(metrics(y[ix],s[ix])["auc"],3))
    sheet=Image.new('RGB',(8*150,6*150))
    for row,group in enumerate([order[y[order]==1],order[y[order]==0],order[y[order]==1][::-1]]):
        for i,j in enumerate(group[:16]):
            with Image.open(out/f'{ids[j]}.webp') as im:
                sheet.paste(im.resize((150,150)),(150*(i%8),150*(2*row+i//8)))
    sheet.save(d/'audit.jpg',quality=92)
    bootstrap(y[test],s[test],fam[test])
    curves(x,y,fold,r['reg'])

if __name__=='__main__':main()
