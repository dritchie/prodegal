"""Run with python3.10 after rebuilding TIPS for 4000 through 6250."""
from coverage_compare import *
from functools import lru_cache
from PIL import Image
T,K,q=load(6250)
rows=inputs(6250)
b=np.array([r['id']//128 for r in rows])
past=[load(s) for s in range(4000,6250,250)]
H,Q=[np.concatenate([r[j] for r in past])[-4096:] for j in (0,2)]
level=np.median(strengths(H,Q)[2].sum(0))
@lru_cache(None)
def get(g,t):
    h=strengths(H,Q,g)[t].sum(0)
    c=level/np.median(h)
    return strengths(T,q,g)[t]*c,h*c

rng=np.random.default_rng(21)
def neighbors(i):
    pool=np.flatnonzero((b!=b[i])&(K[i]<.99999))
    pool=pool[np.argsort(-K[i,pool])]
    unique=[]
    for j in pool:
        if not unique or K[j,unique].max()<.99999: unique.append(j)
    return np.array([unique[:32],*[rng.choice(unique,32,replace=False) for _ in range(10)]])
N=np.array([neighbors(i) for i in range(len(q))])
X=np.load(cache/'6250.npy')
P=np.concatenate([np.load(cache/f'{s}.npy') for s in range(4000,6250,250)])[-4096:]
D=kernel(X,P).astype(float)
np.testing.assert_allclose(kernel(P,keep),H,atol=1e-5)
a,h=get(12,2)
raw=a@w
m=np.zeros_like(a)
for j in range(4):
    m[b==j]=marginal(a[b==j],h,False)*w
orig=m.sum(1)
fixed=orig.argsort()[::-1][:24]
def extras(i):
    return np.vstack([N[i,0],*N[i,1:]])
def remaining(i):
    z=extras(i)
    loads=np.vstack([a[z[0,:8]].sum(0),*[a[r].sum(0) for r in z]])
    return np.exp(-loads)@m[i]/orig[i]
rem=np.array([remaining(i) for i in range(len(q))])
page=['''<!doctype html><meta charset=utf-8><title>Direct competition</title>
<style>body{background:#121618;color:#edf3f3;font:16px/1.5 system-ui;margin:3vw}table{border-collapse:collapse}td,th{text-align:right;padding:.48em;border-bottom:1px solid #465057}td:first-child{text-align:left}a{color:#83dfcf}img{width:100%;display:block}section{display:grid;grid-template-columns:repeat(8,1fr);gap:5px}p{max-width:90ch}th{position:sticky;top:0;background:#253039}</style>
<h1 id="top">Direct competition · Step 6,250</h1><p>Ranked subsets of 506 archived draws. Demand uses the original C12 marginal over four batches and 4,096 prior evaluation draws. Direct divides summed C12 attraction by 1 + scaled historical density. Hybrid applies the same discount to Demand. The exponent and history length apply to direct competition only. Scale sets median density to 1 unless marked ×4. Short demand uses 512 draws with its own median load matched to the original. Scale stays frozen during injections.</p>
<p>Fixed shows median credit lost on the original top 24 after adding 8 or 32 nearest distinct draws from other batches. Random averages ten sets of 32 per draw. Own repeats the 32-neighbor test on each method’s top 24. ESS measures credit concentration across all draws, higher is more spread out. Coverage is weighted mean best keeper similarity, Low restricts to keepers scoring below 20%. Match is mean closest keeper similarity. Under 10% counts low classifier scores. Click a method to see its top 24.</p><table><tr><th>Method<th>Fixed 8<th>Fixed 32<th>Random<th>Own 32<th>ESS<th>Coverage<th>Low<th>Match<th>Score<th>Under 10%<th>Relief<th>Radial''']
gallery=[]
sheet=Image.new('RGB',(12*84,16*84))
def report(name,v,r):
    idx=len(gallery)
    top=v.argsort()[::-1][:24]
    loss=1-r
    vals=[f'{x:.2%}' for x in [np.median(loss[fixed,0]),np.median(loss[fixed,1]),np.median(loss[fixed,2:].mean(1)),np.median(loss[top,1])]]
    best=T[top].max(0)
    low=y<.2
    vals+=[round(v.sum()**2/(v@v)),round(best@w,4),round(np.average(best[low],weights=w[low]),4),round(T[top].max(1).mean(),4),f'{q[top].mean():.1%}',sum(q[top]<.1),*[sum(rows[i][k] for i in top) for k in ['relief','rad']]]
    print(name,*vals)
    page.append(f'<tr><td><a href="#r{idx}">{name}</a><td>'+'<td>'.join(map(str,vals)))
    block=[f'<h2 id="r{idx}">{name} · <a href="#top">Results ↑</a></h2><section>']
    for j,i in enumerate(top):
        f=rows[i]['file']
        block.append(f'<a href="../{f}"><img loading="lazy" src="../{f}">#{rows[i]["id"]} · {q[i]:.1%}</a>')
        if j<12:sheet.paste(Image.open(base/f).resize((82,82)),(84*j,84*idx))
    gallery.append(''.join(block)+'</section>')
report('Demand',orig,rem)
report('Attraction',raw,np.ones_like(rem))
for g,n,mult in [(8,4096,1),(12,4096,1),(16,4096,1),(12,4096,4),(8,512,1),(12,512,1)]:
    d=(D[:,-n:]**g).sum(1)
    c=mult/np.median(d)
    k=K[np.arange(len(q))[:,None,None],N]**g
    extra=np.column_stack((k[:,0,:8].sum(1),k.sum(2)))
    disc=1/(1+c*d)
    ratio=(1+c*d[:,None])/(1+c*(d[:,None]+extra))
    assert np.all((ratio>0)&(ratio<=1))
    suffix=f' {g} / {n}'+(' ×4' if mult==4 else '')
    report('Direct'+suffix,raw*disc,ratio)
    report('Hybrid'+suffix,orig*disc,ratio*rem)
short=strengths(H[-512:],Q[-512:])[2].sum(0)
for factor in (1,level/np.median(short)):
    a=get(12,2)[0]*factor
    for j in range(4):
        m[b==j]=marginal(a[b==j],short*factor,False)*w
    orig=m.sum(1)
    rem=np.array([remaining(i) for i in range(len(q))])
    report('Demand 512 unchanged scale' if factor==1 else 'Short demand 512 rescaled',orig,rem)
(base/'mmd-neighbors/coverage-direct.html').write_text(''.join(page+['</table>']+gallery))
sheet.save(cache/'direct.jpg')
