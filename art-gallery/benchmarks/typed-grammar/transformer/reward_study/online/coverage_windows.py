"""Offline replay with cached TIPS matrices. Run with python3.10."""
from coverage_compare import *
from PIL import Image
windows=[128,256,512,1024,2048]
rng=np.random.default_rng(21)
def score(a,b,H,n):
    h=H[-n:].sum(0)
    c=level/np.median(h)
    m=np.empty_like(a)
    for j in np.unique(b):
        m[b==j]=marginal(a[b==j]*c,h*c,False)*w
    return m,c
def setup(step):
    T,K,q=load(step)
    rows=inputs(step)
    np.testing.assert_allclose(q,[r['q'] for r in rows])
    return T,K,q,rows,np.array([r['id']//128 for r in rows]),np.array([r['relief'] for r in rows]),strengths(T,q)[2]
data={s:setup(s) for s in range(4000,6251,250)}
level=np.median(np.concatenate([d[-1] for d in list(data.values())[:-1]])[-4096:].sum(0))
stats=[]
gallery=[]
sheet=Image.new('RGB',(800,480))
for s in range(5250,6251,250):
    T,K,q,rows,b,r,a=data[s]
    H=np.concatenate([d[-1] for st,d in data.items() if st<s])
    fixed=score(a,b,H,2048)[0].sum(1).argsort()[-24:]
    loads=[]
    for i in fixed:
        pool=np.flatnonzero((b!=b[i])&(K[i]<.99999))
        unique=[]
        for j in pool[np.argsort(-K[i,pool])]:
            if not unique or K[j,unique].max()<.99999:unique.append(j)
        loads.append(np.array([a[unique[:32]].sum(0),*[a[rng.choice(unique,32,False)].sum(0) for _ in range(10)]]))
    stats.append([])
    for n in windows:
        m,c=score(a,b,H,n)
        v=m.sum(1)
        top=v.argsort()[::-1][:24]
        l=-np.expm1(-np.array(loads)*c)
        loss=np.einsum('ijk,ik->ij',l,m[fixed])/v[fixed,None]
        # Replace the oldest 32, holding the calibration fixed.
        old=H[-n:-n+32].sum(0)
        roll=np.einsum('ijk,ik->ij',1-np.exp(np.minimum(c*(old-np.array(loads)),600)),m[fixed])/v[fixed,None]
        best=T[top].max(0)
        stats[-1].append([np.median(loss[:,0]),np.median(loss[:,1:].mean(1)),np.median(roll[:,0]),v.sum()**2/(v@v),best@w,np.average(best[y<.2],weights=w[y<.2]),q[top].mean(),r.mean(),r[top].mean(),v@r/v.sum(),np.median(roll[:,1:].mean(1))])
        gallery.append(f'<h3 id="s{s}-{n}">Step {s} · {n} history · <a href="#top">Results ↑</a></h3><section>')
        for j,i in enumerate(top):
            f=rows[i]['file']
            gallery.append(f'<a href="../{f}"><img loading="lazy" src="../{f}">#{rows[i]["id"]} · {q[i]:.0%}</a>')
            if s in (5250,6250) and n in (128,512,2048) and j<10:
                sheet.paste(Image.open(base/f).resize((78,78)),(80*j,80*((s==6250)*3+[128,512,2048].index(n))))
        gallery.append('</section>')
sheet.save(cache/'windows.jpg')
stats=np.array(stats)
print('mean',stats.mean(0).round(4),'rolling',stats[:,:,2].round(3))
T,K,q,rows,b,r,a=setup(0)
# Within-batch standardized credit gap, then average over the four disjoint test batches.
def gap(v,z):
    return (v[z].mean()-v[~z].mean())/v.std()
early=[]
for j in range(4):
    I=b==j
    k=K[np.ix_(I,I)]
    u=q[I]+2*lam*(T[I]@w)
    p=(k.sum(1)-k.diagonal())/(len(k)-1)
    v=(u-u.mean())/(len(k)-1)-2*lam*(p-p.mean())/(len(k)-2)
    early.append([[gap(v,r[I])]*3])
    pools=[np.flatnonzero((~I)&(r==flag)) for flag in (False,True)]
    for n in windows:
        vals=[]
        for frac in [r[~I].mean(),.65,.9]:
            gaps=[]
            for _ in range(12):
                count=round(n*frac)
                ix=np.r_[rng.choice(pools[0],n-count),rng.choice(pools[1],count)]
                h=a[ix].sum(0)
                c=level/np.median(h)
                gaps.append(gap(marginal(a[I]*c,h*c,False)@w,r[I]))
            vals.append(np.mean(gaps))
        early[-1].append(vals)
early=np.array(early)
print('early',early.mean(0).round(3),early[:,:,0].round(2))
page=['''<!doctype html><meta charset=utf-8><title>History sweep</title>
<style>body{background:#121618;color:#edf3f3;font:16px/1.5 system-ui;margin:3vw}table{border-collapse:collapse}td,th{text-align:right;padding:.48em;border-bottom:1px solid #465057}a{color:#83dfcf}img{width:100%;display:block}section{display:grid;grid-template-columns:repeat(8,1fr);gap:5px}p{max-width:90ch}</style>
<h1 id="top">Coverage · History sweep</h1><h2>Epoch 9 · Does credit favor relief lighting?</h2>
<p>Mean credit for relief graphs minus mean credit for other graphs, in within-batch standard deviations. Each of four batches is scored against histories resampled with replacement from the other three, 12 repetitions per mix. The first column preserves the source prevalence. The others artificially increase it in history only. MMD ignores history. Repeated draws limit how well this simulates longer windows.</p>
<table><tr><th>History<th>Natural<th>65% relief<th>90% relief</tr>''']
for n,row in zip(['MMD']+windows,early.mean(0)):
    page.append(f'<tr><td>{n}'+''.join(f'<td>{v:+.3f}' for v in row))
page.append('''</table><h2>Late checkpoints · Competition</h2><p>C12 calibrated to the same median historical load before each test. Near and random show median credit lost when appending 32 neighbors or 32 random images (ten controls) to history for the same top 24 at 2,048. Rolling also evicts the oldest 32. Calibration stays fixed during injection. Histories use earlier evaluations, not consecutive training draws.</p><p>ESS measures how broadly positive credit is spread. Coverage is weighted best keeper similarity among each window’s top 24. Low restricts to keepers scoring below 20%. Score is top 24 mean. Pool, Top and Credit show relief prevalence overall, in the top 24 and as a share of raw credit. Click a checkpoint row’s window to inspect images.</p>''')
for s,block in zip(['Mean',*range(5250,6251,250)],[stats.mean(0),*stats]):
    page.append(f'<h3>{s}</h3><table><tr><th>Window<th>Near<th>Random<th>Rolling<th>ESS<th>Coverage<th>Low<th>Score<th>Pool<th>Top<th>Credit<th>Rolling random')
    for n,row in zip(windows,block):
        label=n if s=='Mean' else f'<a href="#s{s}-{n}">{n}</a>'
        page.append(f'<tr><td>{label}'+''.join('<td>'+format(v,'.0f' if i==3 else '.4f' if i in (4,5) else '.1%') for i,v in enumerate(row)))
    page.append('</table>')
(base/'mmd-neighbors/coverage-windows.html').write_text(''.join(page+gallery))
