"""Offline replay. Run after rebuild_tips.py 4000 4250 ... 6250. No policy updates."""
from pathlib import Path
import gzip,json,sys
import numpy as np
from scipy.stats import rankdata,spearmanr
from operation_groups import family
root=Path(__file__).resolve().parent
base=root/'../../../../../dist/graph-training/rloo/keeper-e10'
cache=root/'mmd-rebuild'
read=lambda p:json.loads(p.read_bytes())
bank=np.load(cache/'kernel-6250.npz')
w=bank['w']; scale=float(bank['scale'])
atlas=read(base/'keeper-atlas/data.json')
y=np.array([k['scores']['base'] for k in atlas])
keep=np.load(cache/'keepers.npy')
history={r['step']:r for r in read(base/'mmd9/mmd-history.json')}
lam=11.2
def kernel(a,b):
    d=np.maximum(0,1-a@b.T)/scale
    return sum(np.exp(-s*d) for s in (.5,2,8))/3
def load(step):
    if not step:
        z=np.load(root/'keeper-estimator/kernel.npz')
        return z['T'].astype(float),z['K'].astype(float),np.load(root/'keeper-mmd/meta.npz')['q']
    x=np.load(cache/f'{step}.npy')
    T=kernel(x,keep)
    K=kernel(x,x)
    n=len(x)
    diff=(K.sum(dtype=float)-K.trace())/(n*(n-1))-2*(T@w).mean()+w@bank['YY']@w
    assert abs(history[step]['weighted']-diff)<2e-5,(step,diff)
    return T.astype(float),K.astype(float),np.array([d['q'] for d in read(base/f'mmd9/{step}/gallery.json') if d])
def inputs(step):
    rows=[]
    radial=read(base/f'radial-study/{step}.json')
    rad={r['file']:r['s']>=.5 or r['coarse']>=.65 for r in radial}
    for b in range(4):
        f=root/(f'grammar_mmd9/{step}/reuse' if step else 'grammar_pilot250/initial')/f'eval{b}'
        for i,r in enumerate(json.load(gzip.open(f/'rows.gz'))):
            if 'q' not in r:continue
            file=f'mmd9/{step}/reuse/eval{b}/{i}.webp' if step else f'radial-study/base-{b}-{i}.webp'
            ops=set(map(family,r['ops']))
            rows.append(dict(id=b*128+i,q=r['q'],file=file,rad=rad[file],relief='relief' in ops,curl='curl' in ops,dihedral='dihedral' in ops))
    return rows

def strengths(T,q,gamma=12,alpha=600):
    q=q[:,None]
    sat=-np.expm1(-q/.2)
    rel=(q+.02)/(q+y+.04)
    z=alpha*T**gamma
    return [z*sat,z*rel,z*np.sqrt(sat*rel)]
def marginal(a,h,maximum):
    if maximum:
        # Only a unique winner can contribute, and only by the lead over second place.
        second=np.partition(a,-2,axis=0)[-2]
        return np.maximum(0,a-np.maximum(second,h))
    return -np.expm1(-a)*np.exp(-np.maximum(0,a.sum(0)-a+h))
def compare(step,H=None,gamma=12,alpha=600):
    T,K,q=load(step)
    rows=inputs(step)
    np.testing.assert_allclose(q,[r['q'] for r in rows])
    ix=T.argmax(1)
    for i,r in enumerate(rows):
        j=int(ix[i])
        r.update(k=j,sim=T[i,j],kq=y[j])
    windows=[0]+([n for n in [128,512,2048,4096] if n<=len(H[0])] if H else [])
    a=strengths(T,q,gamma,alpha)
    hist=strengths(*H,gamma,alpha) if H else None
    result={}
    for window in windows:
        credits=np.zeros((len(q),5))
        gains=np.zeros((4,len(y)))
        background=[np.zeros(len(y))]*4
        if window:
            background=[v[-window:].sum(0) for v in hist]+[hist[2][-window:].max(0)]
        for batch in range(4):
            I=np.flatnonzero(np.array([r['id']//128 for r in rows])==batch)
            n=len(I);k=K[np.ix_(I,I)]
            p=(k.sum(1)-k.diagonal())/(n-1)
            u=q[I]+2*lam*(T[I]@w)
            credits[I,0]=(u-u.mean())*n/(n-1)-2*lam*(p-p.mean())*n/(n-2)
            for j,z in enumerate([*a,a[2]]):
                m=marginal(z[I],background[j],j==3)
                credits[I,j+1]=m@w
                gains[j]+=m.sum(0)*w
                # Check a direct deletion against the closed form.
                f=(lambda v:np.maximum(v.max(0),background[j])) if j==3 else (lambda v:-np.expm1(-v.sum(0)-background[j]))
                np.testing.assert_allclose(m[0],f(z[I])-f(z[I[1:]]),atol=1e-11)
        ranks=rankdata(-credits,axis=0,method='average')
        stats=[]
        for j in range(5):
            order=np.argsort(-credits[:,j],kind='stable')
            top=order[:24]
            best=T[top].max(0)
            low=y<.2
            def avg(key):return float(np.mean([rows[i][key] for i in top]))
            s=dict(q=q[top].mean(),rad=avg('rad'),relief=avg('relief'),curl=avg('curl'),dihedral=avg('dihedral'),
                sim=T[top].max(1).mean(),low=int(low[ix[top]].sum()),coverage=best@w,lowcov=np.average(best[low],weights=w[low]),
                overlap=len(set(top)&set(np.argsort(-credits[:,0])[:24])),distinct=len(set(ix[top])))
            if j:
                v=credits[:,j]
                s.update(zero=int((v==0).sum()),ess=v.sum()**2/(v@v),share=np.sort(gains[j-1])[-25:].sum()/gains[j-1].sum(),
                    lowshare=gains[j-1,low].sum()/gains[j-1].sum(),peak=v.max()/v.sum())
            stats.append(s)
        result[window]=dict(scores=credits.tolist(),ranks=ranks.tolist(),stats=stats)
    return dict(rows=rows,windows=result)

def report(step,res):
    for h,d in res['windows'].items():
        print(step,h,'score radial relief curl dihedral nearest low coverage lowcov overlap unique zeros ESS top25 lowshare peak')
        for name,s in zip('MABCD',d['stats']):print(name,*[round(v,4) for v in s.values()])
if __name__=='__main__':
    output={}
    for step in map(int,sys.argv[1:]):
        hist=[load(s) for s in range(max(4000,step-2250),step,250)]
        H=(np.concatenate([v[0] for v in hist]),np.concatenate([v[2] for v in hist])) if hist else None
        output[step]=compare(step,H)
        report(step,output[step])
    path=base/'mmd-neighbors/coverage.json'
    path.with_suffix('.tmp').write_text(json.dumps(output,separators=(',',':'),allow_nan=False))
    path.with_suffix('.tmp').replace(path)
