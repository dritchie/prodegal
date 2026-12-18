"""Matched Study 05/06 image vs graph ranking probes, no encoder fine-tuning."""
from rejection6 import *
out=Path('models163')
pool=out/'pool'
records=[r for f in sorted(pool.glob('?-??.metrics')) for r in read(f)]
mapping.update({k:r['id'] for g in five.groups for k,r in zip(g['images'],g['rows'])})
record_keys=[r['id'] for r in records]
index={k:j for j,k in enumerate(record_keys)}
assert len(mapping)==len(set(mapping.values()))==940
ids940=np.array([index[mapping[k]] for k in keys if k in mapping])
assert keys[-940:]==[k for k in keys if k in mapping]
def full(x):
    return np.vstack([np.zeros((len(keys)-940,x.shape[1])),x])
def main():
    g=np.load(out/'graphs.npz')
    assert list(g['ids'])==record_keys
    h=g['x'][ids940].astype(float)
    counts=g['counts'][ids940].astype(float)
    assert counts.shape[0]==940
    n=np.log1p(counts.sum(1,keepdims=True))
    reps={'Length':full(n),'Operations':full(norm(counts))}
    for j in range(6):
        reps[f'Layer {4 if j<3 else 8} · {["mean","nodes","last"][j%3]}']=full(norm(h[:,j]))
    train=v5(five.train)+tr6
    test=v5(five.test)+te6
    negs=neg[1][6:]+ne6
    assert len(train)==78 and len(test)==40
    img=norm(np.load(d/'TIPS.npy')[:,2].astype(float))
    z=np.array(pairidx(train))
    l,r=z.T
    gen=np.random.default_rng(490)
    folds=[q for _ in range(3) for q in np.array_split(gen.permutation(len(train)),5)]
    def gram(x):
        diff=x[l]-x[r]
        return diff@diff.T
    im=gram(img)
    def fit(g,weight):
        # Equalize average squared pair distances within each fit before mixing features.
        kg=gram(g)
        def mix(mask):
            return np.sqrt(im.diagonal()[mask].mean()/kg.diagonal()[mask].mean())*weight
        result=[]
        for reg in (.1,1.,10.):
            margins=np.zeros((3,len(l)))
            for j,q in enumerate(folds):
                train_mask=np.ones(len(train),bool)
                train_mask[q]=False
                keep=train_mask.repeat(5)
                scale=mix(keep)
                k=(im*(1-weight**2)+kg*scale**2)
                margins[j//5,~keep]=k[~keep][:,keep]@solve(k[keep][:,keep],reg)
            result.append((float(np.logaddexp(0,-margins).mean()),float((margins>0).mean()),reg))
        loss,cv,reg=min(result)
        scale=mix(slice(None))
        x=np.hstack([img*np.sqrt(1-weight**2),g*scale])
        diff=x[l]-x[r]
        w=diff.T@solve(diff@diff.T,reg)
        y=x@w
        return dict(loss=loss,cv=cv,reg=reg,share=weight**2,scale=scale,held=check(y,test,negs),pairs=metrics(test,y)[:,0].tolist()),w
    results={};heads={}
    def add(name,x,shares):
        trials=[fit(x,np.sqrt(s)) for s in shares]
        result,w=min(trials,key=lambda p:p[0]['loss'])
        results[name]=result
        heads[name]=w
        print(name,result['reg'],round(result['share'],2),round(result['loss'],3),round(result['cv'],3),np.round(result['held'],3),flush=True)
    add('TIPS',img,[0])
    for name,x in reps.items():
        add(name,x,[1])
        add('TIPS + '+name,x,[.1,.25,.5])
    np.savez(out/'graph_heads.npz',**heads)
    (out/'graph_eval.json').write_text(json.dumps(results))
if __name__=='__main__':main()
