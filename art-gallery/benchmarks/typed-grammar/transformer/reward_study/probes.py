"""Cross-validate only on the original 122 ranks. Freeze Study 06 scores without reading its votes."""
from learn122 import *
d=Path('models122')
labels=read(d/'probe_keys.json')
assert labels[:len(keys)]==keys and len(labels)==1552
a,b=np.array(pairidx(train122)).T
rng=np.random.default_rng(4853)
folds=[q for _ in range(3) for q in np.array_split(rng.permutation(122),5)]
def norm(x):return x/np.linalg.norm(x,axis=1,keepdims=True)
def solve(k,reg):
    # L2 pairwise logistic objective in dual coordinates. Frobenius upper bound on curvature.
    L=reg+.25*np.linalg.norm(k)
    beta=(np.sqrt(L)-np.sqrt(reg))/(np.sqrt(L)+np.sqrt(reg))
    w=np.zeros(len(k))
    v=w.copy()
    for i in range(int(24*np.sqrt(L/reg))+1):
        u=v+(1/(1+np.exp(k@v))-reg*v)/L
        v=u+beta*(u-w)
        w=u
    assert abs(reg*w-1/(1+np.exp(k@w))).max()<1e-5
    return w
def run(x,name,reg):
    z=x[a]-x[b]
    k=z@z.T
    pred=np.zeros((3,122,5))
    for i,q in enumerate(folds):
        mask=np.ones(122,bool);mask[q]=False
        keep=mask.repeat(5)
        coef=solve(k[keep][:,keep],reg)
        pred[i//5,q]=(k[~keep][:,keep]@coef).reshape(-1,5)
    w=z.T@solve(k,reg)
    y=x@w
    result=dict(model=name,reg=reg,cv=float((pred>0).mean()),loss=float(np.logaddexp(0,-pred).mean()),**evaluate(y))
    return result,w,y
def main():
    results=[];weights={};scores={}
    for name in ['SigLIP2','DINOv2','TIPS','TIPSv2','Art']:
        x=np.load(d/(name+'.npy')).astype(float)
        parts=[norm(v) for v in x.transpose(1,0,2)]
        if name=='SigLIP2':
            print('min reference cosine',np.min((parts[0][:len(X)]*X).sum(1)))
            assert np.min((parts[0][:len(X)]*X).sum(1))>.9999
        names=['CLS1','CLS2','patch'] if len(parts)==3 else ['pool' if name=='SigLIP2' else 'CLS','patch']
        options=list(zip(names,parts))
        if len(parts)>1:options.append(('combined',norm(np.hstack(parts))))
        for label,h in options:
            for reg in [.1,1.,10.]:
                key=f'{name}-{label}-{reg}'
                r,w,y=run(h,name+' '+label,reg)
                results.append(r)
                weights[key]=w
                scores[key]=y
                if name=='SigLIP2' and label=='pool' and reg==1.:
                    assert r['pairs']==[56,74]
        print(name,flush=True)
    np.savez(d/'probe_heads.npz',**weights)
    np.savez(d/'probe_scores.npz',**scores)
    (d/'probe.json').write_text(json.dumps(results))
if __name__=='__main__':main()
