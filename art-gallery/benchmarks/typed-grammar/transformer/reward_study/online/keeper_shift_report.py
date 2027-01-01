"""Diagnostic comparison of the frozen survey and archived blind votes. No training."""
from keeper_survey import np,out,s,y,shift,labs,expit,json
from keeper_correction import val,blind,te,hits,cost,at,table,header
from keeper_five_curve import paired
from PIL import Image
from pathlib import Path
import io,zipfile
out=out.parent/'keeper-shift'
out.mkdir(exist_ok=True)
bank=np.load(out.parent/'keeper-seedmix/scores.npz')
ev=bank['ev']
np.testing.assert_array_equal(ev,np.r_[val,te,blind])
z=s.copy()
z[ev]+=np.mean([bank[f'seed{i}']-bank['plain'] for i in range(8)],0)
z+=shift(z,val,45)
g=np.load(out.parent/'keeper-within/scores.npz')['group']
sets=[('Survey',te),('Blind',blind),('Blind 1750–3620',blind[:1500]),('Blind 6000',blind[1500:])]
rows=[]
for name,i in sets:
    h=i[s[i]<-1]
    rows.append([name,len(i),sum(y[i]),f'{y[i].mean():.1%}',hits(s,i),cost(s,i),f'{cost(s,i)/sum(~y[i]):.2%}',hits(z,i),cost(z,i),f'{hits(z,h)} / {sum(y[h])}'])
print(rows)
html=header+"""<small>KEEPER STUDY &nbsp; / &nbsp; <a href="keeper-seedmix.html">CLUSTER STABILITY</a></small>
<h1>Why the reviews disagree</h1>
<p><b>The 50% threshold operates very differently across the sets.</b> The original accepts 0.89% of survey passes and 7.06% of blind passes. At a shared 7% false-positive rate the adjustment gains two survey and six blind hits, but both intervals include zero.</p>
<p>The blind sets have more dense textures and fewer nearly flat images. Group 12 accounts for 22.1% of blind images and 7.1% of survey images. Group 8 moves in the opposite direction, from 26.3% of survey images to 7.0% of blind images. The adjustment loses some clearly structured radial and flowing designs. At comparable original scores and visual groups, blind images earn fewer keeper votes. Selection effects could explain that gap without a change in taste.</p>
<p>We compare the original linear classifier with the mean of eight 12-group weight changes. The adjusted model keeps its previous selection offset throughout the first table. All comparisons use the same archived votes. No new fitting or voting.</p>
<h2>Fixed 50% threshold</h2><p>FP rate is the fraction of human passes that cross the threshold. Hard hits count keepers originally scored below 26.9%.</p>"""+table(['Set','Images','Keepers','Rate','Original hits','Original FP','FP rate','Mean hits','Mean FP','Hard hits'],rows)
html+='<h2>Compare at the same false-positive rates</h2><p>Each pair shows original → mean hits at equal cost within each set. Thresholds are chosen retrospectively, rounding the number of false positives to the nearest image. Absolute hit counts depend on the number of keepers in each set.</p>'
rows=[]
for rate in [.005,.009,.02,.03,.05,.07,.1]:
    row=[f'{rate:.1%}']
    for name,i in sets:
        n=round(sum(~y[i])*rate)
        row.append(f'{at(s,i,n)} → {at(z,i,n)}')
    rows.append(row)
print(rows)
html+=table(['FP rate',*[name for name,i in sets]],rows)
rows=[]
for rate in [.009,.07]:
    for name,i in sets[:2]:
        n=round(sum(~y[i])*rate)
        lo,hi=paired(dict(Original=s,Specialists=z),y,i,n)
        rows.append([name,f'{rate:.1%}',n,at(z,i,n)-at(s,i,n),f'{lo:+d} to {hi:+d}'])
print(rows)
html+='<p>Paired 95% intervals use 2,000 image-level bootstrap samples. Related images may narrow them. The rate comparison follows earlier analyses and is exploratory.</p>'+table(['Set','Rate','FP','Extra hits','95% interval'],rows)
bins=np.digitize(s,[-3,-2,-1,0,1])
def shares(i,k):
    a=i[bins[i]==k]
    return f'{sum(y[a])} / {len(a)} ({y[a].mean():.1%})'
html+='<h2>Human keeper rates by original score</h2>'+table(['Approx. score','Survey','Blind'],[[label,shares(te,k),shares(blind,k)] for k,label in enumerate(['Below 5%','5–12%','12–27%','27–50%','50–73%','73% and up'])])
def standardize(code):
    # Overlap weights. Compare both sets using identical within-stratum counts.
    num=np.zeros(2)
    total=0
    ix=np.zeros(2)
    variance=0.
    for k in np.unique(code):
        q=[i[code[i]==k] for i in [te,blind]]
        sizes=np.array(list(map(len,q)))
        if sizes.min()<5:continue
        ix+=sizes
        wt=sizes.min()
        num+=wt*np.array([y[i].mean() for i in q])
        total+=wt
        variance+=wt**2*sum(y[i].var(ddof=1)/len(i) for i in q)
    return num/total,total,ix,variance**.5/total
fine=np.digitize(s,np.arange(-4,2.1,.5))
rows=[]
for label,c in [('Visual groups',g),('Score bands',fine),('Both',fine*12+g)]:
    p,total,ix,se=standardize(c)
    gap=p[1]-p[0]
    rows.append([label,total,*[f'{q:.2%}' for q in p],f'{100*gap:+.2f}',f'{100*(gap-1.96*se):+.2f} to {100*(gap+1.96*se):+.2f}'])
print(rows)
html+='<h2>Matching the mix of images</h2><p>Compare human keeper rates after giving the same weight to each shared stratum in both sets. Weight is the smaller image count in that stratum. Cells with fewer than five examples on either side are excluded. Score bands use half-logit steps from −4 to 2 and two tails. The 12 visual groups were fixed in the prior study. Gap is blind minus survey in percentage points. Approximate 95% intervals assume independent images within fixed cells. This cannot distinguish a change in taste from unmeasured image differences.</p>'+table(['Match on','Effective pairs','Survey','Blind','Gap','Approx. interval'],rows)
rows=[]
for k in range(12):
    row=[k+1]
    for i in (te,blind):
        j=i[g[i]==k]
        row.extend([f'{len(j)/len(i):.1%}',f'{sum(y[j])} / {len(j)}',f'{hits(z,j)-hits(s,j):+d}'])
    rows.append(row)
html+='<h2>Visual groups</h2><p>Share of images, keeper fraction and change in hits at the fixed 50% threshold.</p>'+table(['Group','Survey share','Keepers','Δ hits','Blind share','Keepers','Δ hits'],rows)
man=[json.loads((out.parent/f'live/blind-direct{tag}-v2/manifest.json').read_text()) for tag in ['1750-3620','6000']]
def asset(k):
    if k>=27088:
        j,num=divmod(int(k)-27088,1500)
        tag=['1750-3620','6000'][j]
        return f'live/blind-direct{tag}-v2/{man[j][num]["file"]}.webp'
    for f,l in zip(['grammar_bench','grammar_active','grammar_active2','grammar_active3'],labs):
        if k<len(l['ids']):
            dest=out/f'{f}-{k}.jpg'
            with zipfile.ZipFile(Path(f)/f'{k//256:03}.zip') as b:
                Image.open(io.BytesIO(b.read('448/'+str(l['ids'][k])))).convert('RGB').save(dest,quality=94)
            return str(dest.relative_to(out.parent))
        k-=len(l['ids'])
sheet=Image.new('RGB',(800,960))
html+='<h2>Visual checks</h2><p>First five images in review order from the two groups with the largest absolute share differences, followed by keepers lost by the adjusted score. Open an image for the archived review asset.</p>'
gap=np.bincount(g[te])/len(te)-np.bincount(g[blind])/len(blind)
for r,k in enumerate([gap.argmax(),gap.argmin(),None]):
    for j,(title,i) in enumerate(sets[:2]):
        ids=i[g[i]==k] if k is not None else i[y[i]&(s[i]>=0)&(z[i]<0)]
        html+=f'<h3>{title} · '+(f'group {k+1}' if k is not None else 'lost keepers')+'</h3><article>'
        for col,n in enumerate(ids[:5]):
            path=asset(n)
            sheet.paste(Image.open(out.parent/path).resize((160,160)),(160*col,160*(2*r+j)))
            label='Keeper' if y[n] else 'Pass'
            html+=f'<div><a href="{path}"><img src="{path}" alt="{label}"></a>{label}<br>{expit(s[n]):.1%} → {expit(z[n]):.1%}</div>'
        html+='</article>'
sheet.save(out/'review.jpg')
(out.parent/'keeper-shift.html').write_text(html+'</html>')
