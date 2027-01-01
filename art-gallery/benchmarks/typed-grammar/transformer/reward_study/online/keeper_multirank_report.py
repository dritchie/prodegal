"""Evaluate multi-direction MLP updates on the frozen benchmark."""
from keeper_survey import np,expit,out,tr,te,y,s,cost,shift,m
from PIL import Image
from scipy.stats import rankdata

out=out.parent/'keeper-multirank'
data=np.load(out/'scores.npz')
np.testing.assert_allclose(data['s'],s,atol=.0002)
delta=np.column_stack((np.zeros(len(s)),data['d']))
assert delta.shape==(30088,37) and np.isfinite(delta).all()
val=np.load('balanced/fits/linear-False.npz')['valid']
assert np.isin(val,tr).all() and len(val)==3596
blind=np.arange(len(y)-3000,len(y))
def hits(z,i):
    return int(np.sum((z[i]>=0)&y[i]))
def describe(k):
    if not k:return 'Original'
    _,n,kind,white,g=data['settings'][k-1]
    return f"{int(n)} groups · {'local contrast' if kind else 'centroid'}{' · whitened' if white else ''} · {g:+g}"
def select(n):
    choices=[]
    for k,d in enumerate(delta.T):
        z=s+d
        b=0 if n is None else shift(z,val,n)
        choices.append((hits(z+b,val),-cost(z+b,val),-k,b))
    _,_,idx,b=max(choices)
    return -idx,b
models={'Original':(0,0),'Raw':select(None),'Matched':select(cost(s,val)),'Double':select(2*cost(s,val))}
raw_cost=cost(s+delta[:,models['Raw'][0]],val)
models['Fixed bias']=(0,shift(s,val,raw_cost))
def auc(z,i):
    pos=y[i]
    n=pos.sum()
    return (rankdata(z[i])[pos].sum()-n*(n+1)/2)/(n*(len(i)-n))
def save(k,b,name):
    if k:
        j,_,_,_,gain=data['settings'][k-1]
        key=data[f'K{int(j)}']
        offset=data[f'B{int(j)}']
        value=data[f'V{int(j)}']*np.float32(gain)
        assert np.linalg.matrix_rank(key)==len(key)==np.linalg.matrix_rank(value)
    else:
        key,offset,value=np.zeros((1,3072),'f'),np.zeros(1,'f'),np.zeros((1,768),'f')
    np.savez(out/f'{name}.npz',key=key,offset=offset,value=value,logit_bias=b)
html="""<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1"><title>Multi-direction keeper edits</title>
<style>body{margin:5vw auto;padding:0 4%;max-width:1000px;background:#15191b;color:#ede9e1;font:16px/1.55 system-ui}h1{font:48px Georgia;margin:12px 0}h2{margin-top:40px}small,a{color:#91dcca}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}td,th{padding:9px;text-align:right;border-bottom:1px solid #384042}td:first-child,th:first-child{text-align:left}section{overflow:auto}article{display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:14px}img{width:100%;display:block}p{max-width:78ch}</style>
<small>KEEPER STUDY &nbsp; / &nbsp; <a href="keeper-rank1.html">RANK ONE</a></small>
<h1>Keeper coverage by visual group</h1>
<p><b>12 groups recovered 21 blind keepers and lost none.</b> Gains reached nine groups. False positives rose from 187 to 242. At 242 false positives this ranking found six more keepers than the original ranking. At 187 it found one fewer. The survey gave 91 hits against 92 for a bias shift at 58 false positives.</p>
<p>Each edit combines several directions in the final SigLIP MLP. We used 18,129 training examples to construct directions, including 1,289 missed keepers and 256 keepers above 73% confidence. Another 3,596 training examples selected the settings. The original head had seen both groups.</p>
<p>Raw maximizes hits across 36 edits at 50% without changing the intercept. Matched and Double allow an intercept shift targeting 45 and 90 false positives on the selection set. Ties favor fewer false positives, then the original. Fixed bias is a head-only control chosen to match Raw false positives on the selection set and then frozen. Bias-only hits use the unedited ranking at each row’s observed false-positive count, a retrospective comparison using evaluation labels.</p>"""
for name,(k,b) in models.items():
    save(k,b,name)
    print(name,describe(k),b)
    if name!='Original':html+=f'<div><a href="keeper-multirank/{name}.npz">{name}</a> — {describe(k)} · bias {b:+.4f}</div>'
for title,i in [('Survey holdout',te),('Blind reviews combined',blind),('Blind · 1750–3620',blind[:1500]),('Blind · 6000',blind[1500:]),('Selection',val)]:
    p=i[y[i]]
    html+=f'<h2>{title}</h2>{len(p):,} keepers · {len(i)-len(p):,} passes<section><table><tr><th>Model<th>Hits<th>Recovered<th>Lost<th>False positives<th>Precision<th>Bias-only hits<th>ROC AUC</tr>'
    for name,(k,b) in models.items():
        z=s+delta[:,k]+b
        hit=z[p]>=0
        fp=cost(z,i)
        vals=[hit.sum(),sum(hit&(s[p]<0)),sum(~hit&(s[p]>=0)),fp,f'{hit.sum()/(hit.sum()+fp):.1%}',hits(s+shift(s,i,fp),i),f'{auc(z,i):.4f}']
        print(title,name,*vals)
        html+=f'<tr><td>{name}'+''.join(f'<td>{v}' for v in vals)+'</tr>'
    html+='</table></section>'
    z=s+delta[:,models['Raw'][0]]
    strong=p[s[p]>=1]
    n=cost(z,i)
    control=s+shift(s,i,n)
    win=sum((z[p]>=0)&(control[p]<0))
    loss=sum((z[p]<0)&(control[p]>=0))
    print(title,'strong',len(strong),'lower',sum(z[strong]<s[strong]),'lost',sum(z[strong]<0),'vs control',win,loss)
    html+=f'<p>Raw lowers the scores of {sum(z[strong]<s[strong])} of {len(strong)} confident keepers, with {sum(z[strong]<0)} dropping below 50%. Compared with the matched bias-only control, Raw finds {win} different keepers and misses {loss} that the control finds.</p>'
# Reconstruct the previous sweep's selection without looking at holdout labels.
prev=out.parent/'keeper-rank1'
prior=np.column_stack([np.zeros(len(s))]+[np.load(prev/f'{f}.npz')['d'] for f in ['pass','scores']])
html+='<h2>Same false-positive count</h2><p>For comparison only, adjust each selected ranking to the original false-positive count on each evaluation set. Rank-one settings use the same selection protocol. These thresholds use evaluation labels.</p><section><table><tr><th>Selection<th>Survey · 45 FP<th>Blind · 187 FP</tr>'
for label,bank in [('Rank one',prior),('Multiple',delta)]:
    for mode,n in [('Raw',None),('Matched',45),('Double',90)]:
        def objective(k):
            z=s+bank[:,k]
            if n is not None:z=z+shift(z,val,n)
            return hits(z,val),-cost(z,val)
        k=max(range(bank.shape[1]),key=objective)
        z=s+bank[:,k]
        counts=[hits(z+shift(z,i,cost(s,i)),i) for i in [te,blind]]
        print(label,mode,'fixed FP',counts)
        html+=f'<tr><td>{label} · {mode}<td>{counts[0]}<td>{counts[1]}</tr>'
html+='</table></section>'
# Compare all operating points using a single partition for each table.
for n in sorted(set([6]+[int(data['settings'][k-1,1]) for k,b in models.values() if k])):
    group=data[f'g{n}']
    html+=f'<h2>Blind keepers · {n} groups</h2><p>Nearest cluster assignments use the frozen encoder. Each cell gives hits and the number gained and lost relative to the original. Group numbers are local to each partition.</p><section><table><tr><th>Group<th>Keepers<th>Original<th>Raw<th>Matched<th>Double</tr>'
    for j in range(n):
        i=blind[(group[blind]==j)&y[blind]]
        row=[j+1,len(i),hits(s,i)]
        for name in ['Raw','Matched','Double']:
            k,b=models[name]
            zz=s[i]+delta[i,k]+b
            row.append(f'{sum(zz>=0)} (+{sum((zz>=0)&(s[i]<0))} / −{sum((zz<0)&(s[i]>=0))})')
        print(n,row)
        html+='<tr>'+''.join(f'<td>{v}' for v in row)+'</tr>'
    html+='</table></section>'
    if n==6:
        atlas=Image.new('RGB',(600,720))
        html+='<h3>Examples from Blind 6000</h3><p>First five keepers in review order per group.</p>'
        for j in range(n):
            html+=f'<h4>Group {j+1}</h4><article>'
            for col,k in enumerate((np.where((group[-1500:]==j)&y[-1500:])[0]-1500)[:5]):
                path=f'live/blind-direct6000-v2/{m[k]["file"]}.webp'
                atlas.paste(Image.open(out.parent/path).resize((120,120)),(120*col,120*j))
                html+=f'<a href="{path}"><img src="{path}" alt="Draw {k+1500}"></a>'
            html+='</article>'
        atlas.save(out/'atlas.jpg')
html+='<h2>Raw edit · Blind 6000</h2><p>Largest changes in each group among archived reviews. Flowing contours and dense repeating textures appear in both recovered keepers and false positives. The strongest confidence drops include isolated rings and quiet gradients. These extremes illustrate the tradeoff rather than typical frequencies. Open the image to inspect the original.</p>'
z=s+delta[:,models['Raw'][0]]
sheet=Image.new('RGB',(800,640))
for row,(title,mask) in enumerate([('Recovered keepers',y&(s<0)&(z>=0)),('New false positives',~y&(s<0)&(z>=0)),('Keepers still missed',y&(s<0)&(z<0)),('Keepers losing confidence',y&(z<s))]):
    ids=np.where(mask[-1500:])[0]-1500
    if not len(ids):continue
    html+=f'<h3>{title}</h3><article>'
    for col,k in enumerate(ids[np.argsort(-abs(expit(z[ids])-expit(s[ids])))[:5]]):
        path=f'live/blind-direct6000-v2/{m[k]["file"]}.webp'
        sheet.paste(Image.open(out.parent/path).resize((160,160)),(160*col,160*row))
        html+=f'<div><a href="{path}"><img src="{path}" alt="Draw {k+1500}"></a>#{k+1500} · {expit(s[k]):.1%} → {expit(z[k]):.1%}</div>'
    html+='</article>'
sheet.save(out/'inspection.jpg')
html+='<h2>All unadjusted settings</h2><section><table><tr><th>Direction and strength<th>Selection hits<th>Survey hits<th>Survey FP<th>Blind hits<th>Blind FP</tr>'
for k,d in enumerate(delta.T):
    u=s+d
    html+=f'<tr><td>{describe(k)}<td>{hits(u,val)}<td>{hits(u,te)}<td>{cost(u,te)}<td>{hits(u,blind)}<td>{cost(u,blind)}</tr>'
html+="""</table></section><h2>Reproduce the edit</h2>
<p>At vision_model.encoder.layers[11].mlp.fc2 add value.T @ key to the weight and offset @ value to the bias. Add logit_bias to the joint natural linear score. We verified all 36 settings against direct edits on four images.</p>
<p>Spherical k-means clusters missed keepers by pooled SigLIP MLP activations centered on passes. Each key uses its group mean or its difference from nearby rejected examples. Whitening applies the regularized inverse covariance. Values point from each group toward nearby confident keepers in the residual stream. Strength scales the combined update relative to the median pooled residual norm. All groups act simultaneously. These are reused evaluation sets and sigmoid outputs may be miscalibrated.</p>"""
(out.parent/'keeper-multirank.html').write_text(html)
