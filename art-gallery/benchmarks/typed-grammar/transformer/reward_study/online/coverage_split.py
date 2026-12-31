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
out=base/'mmd-neighbors/coverage-split.html'
page=['''<!doctype html><meta charset=utf-8><title>Coverage replay</title>
<style>body{background:#121618;color:#edf3f3;font:16px/1.5 system-ui;margin:4vw}table{border-collapse:collapse}td,th{text-align:right;padding:.5em;border-bottom:1px solid #465057}td:first-child{text-align:left}a{color:#83dfcf}img{width:100%;display:block}section{display:grid;grid-template-columns:repeat(8,1fr);gap:5px}p{max-width:85ch}</style>
<h1>Coverage replay · Step 6,250</h1><p>506 draws in four batches. History uses 4,096 earlier evaluation draws. All kernels calibrated to the same median historical load. C combines absolute and relative quality, A uses absolute, R uses relative. First setting earns credit, second consumes historical demand.</p>
<p>Removal is the median percentage of original credit lost after adding 8 or 32 distinct nearest draws from other batches. Random uses ten sets of 32. Fixed uses the original C12 top 24. Own uses each row’s top 24. ESS measures how many equally credited draws would give this concentration. Coverage uses density-weighted best similarity across the top 24, also shown for keepers scoring below 20%.</p><table><tr><th>Reward / history<th>Fixed 8<th>Fixed 32<th>Random<th>Own 32<th>ESS<th>Coverage<th>Low<th>Mean score<th>Radial<th>Relief<th>Shared with first''']
gallery=[]
sheet=Image.new('RGB',(12*98,8*98))
for idx,(g,t,d,u) in enumerate([(12,2,12,2),(16,2,16,2),(24,2,24,2),(12,2,12,0),(24,2,12,2),(24,2,12,0),(24,1,12,0),(24,2,8,2)]):
    a,_=get(g,t)
    z,h=get(d,u)
    m=np.zeros_like(a)
    for j in range(4):
        I=b==j
        m[I]=marginal(a[I],h,False)*w
        np.testing.assert_allclose(m[I][0],w*np.exp(-h-a[I][1:].sum(0))*(-np.expm1(-a[I][0])),atol=1e-12)
    v=m.sum(1)
    top=v.argsort()[::-1][:24]
    if idx==0: fixed=top
    def loss(i):
        near=N[i,0]
        extra=np.vstack([z[near[:8]].sum(0),z[near].sum(0),*[z[r].sum(0) for r in N[i,1:]]])
        return (-np.expm1(-extra)@m[i])/v[i]
    r=np.array([loss(i) for i in fixed])
    own=np.median([loss(i)[1] for i in top])
    best=T[top].max(0)
    low=y<.2
    name=f"{'ARC'[t]}{g} / {'ARC'[u]}{d}"
    vals=[f'{x:.2%}' for x in [np.median(r[:,0]),np.median(r[:,1]),np.median(r[:,2:].mean(1)),own]]
    vals+=[round(v.sum()**2/(v@v)),round(best@w,4),round(np.average(best[low],weights=w[low]),4),f'{q[top].mean():.1%}',*[sum(rows[i][k] for i in top) for k in ['rad','relief']],len(set(top)&set(fixed))]
    print(name,*vals)
    page.append(f'<tr><td><a href="#r{idx}">{name}</a><td>'+'<td>'.join(map(str,vals)))
    gallery.append(f'<h2 id="r{idx}">{name}</h2><section>')
    for j,i in enumerate(top):
        f=rows[i]['file']
        gallery.append(f'<a href="../{f}"><img loading="lazy" src="../{f}">#{rows[i]["id"]} · {q[i]:.1%}</a>')
        if j<12:sheet.paste(Image.open(base/f).resize((96,96)),(98*j,98*idx))
    gallery.append('</section>')
out.write_text(''.join(page+['</table>']+gallery))
sheet.save(cache/'split.jpg')
