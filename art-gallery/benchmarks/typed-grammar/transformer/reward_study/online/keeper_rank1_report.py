"""Evaluate rank-one MLP updates on the frozen benchmark."""
from keeper_survey import np,expit,out,tr,te,y,s,cost,shift,m
from PIL import Image
from scipy.stats import rankdata

out=out.parent/'keeper-rank1'
data=np.load(out/'scores.npz')
np.testing.assert_allclose(data['s'],s,atol=.0002)
first=np.load(out/'pass.npz')
np.testing.assert_allclose(first['s'],s,atol=.0002)
delta=np.column_stack((np.zeros(len(s)),first['d'],data['d']))
def source(k):
    return (first,k-1,'Pass') if k<=24 else (data,k-25,'Midpoint')
val=np.load('balanced/fits/linear-False.npz')['valid']
assert np.isin(val,tr).all() and len(val)==3596
blind=np.arange(len(y)-3000,len(y))
def hits(z,i):
    return int(np.sum((z[i]>=0)&y[i]))
def describe(k):
    if not k:return 'Original'
    src,j,center=source(k)
    a,b,g=src['params'][j]
    key=['Miss vs confident','Miss vs matched pass','Whitened miss vs confident','Whitened miss vs matched pass'][int(a)]
    value=['confident direction','head direction'][int(b)]
    return f'{center} · {key} · {value} · {g:g}'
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
        src,i,_=source(k)
        a,j,g=src['params'][i]
        key=src['K'][int(a)]
        offset=src['B'][int(a)]
        value=src['V'][int(j)]*np.float32(src['scale']*g)
    else:
        key,offset,value=np.zeros(3072,'f'),0.,np.zeros(768,'f')
    np.savez(out/f'{name}.npz',key=key,offset=offset,value=value,logit_bias=b)
html="""<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1"><title>Rank-one keeper edits</title>
<style>body{margin:5vw auto;padding:0 4%;max-width:1000px;background:#15191b;color:#ede9e1;font:16px/1.55 system-ui}h1{font:48px Georgia;margin:12px 0}h2{margin-top:40px}small,a{color:#91dcca}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}td,th{padding:9px;text-align:right;border-bottom:1px solid #384042}td:first-child,th:first-child{text-align:left}section{overflow:auto}article{display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:14px}img{width:100%;display:block}p{max-width:78ch}</style>
<small>KEEPER STUDY &nbsp; / &nbsp; <a href="keeper-blocks.html">BLOCK SCALING</a></small>
<h1>Targeting missed keepers</h1>
<p><b>Result.</b> The largest coverage gain came with a drop in blind precision from 47.5% to 16.8%. At the same false-positive count, the original ranking recovered 43 more blind keepers. The more conservative Matched edit gained one hit over that control on blind reviews and tied it on the survey.</p>
<p>Each update changes one direction in the final SigLIP MLP. We used 18,129 training examples to construct directions, including 1,289 missed keepers and 256 keepers above 73% confidence. Another 3,596 training examples selected the settings. The original head had seen both groups.</p>
<p>Raw maximizes hits across both rounds at 50% without changing the intercept. Matched and Double allow an intercept shift targeting 45 and 90 false positives on the selection set. Ties favor fewer false positives, then the original. Fixed bias is a head-only control chosen to match Raw false positives on the selection set and then frozen. Bias-only hits use the unedited ranking at each row’s observed false-positive count, a retrospective comparison using evaluation labels.</p>"""
for name,(k,b) in models.items():
    save(k,b,name)
    print(name,describe(k),b)
    if name!='Original':html+=f'<div><a href="keeper-rank1/{name}.npz">{name}</a> — {describe(k)} · bias {b:+.4f}</div>'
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
html+='<h2>Raw edit · Blind 6000</h2><p>Largest changes in each group among archived reviews. Several newly recovered works use a small bright focal point against a quiet field. Sparse marks also appear among the new false positives. The largest confidence drops cluster around dense, high-contrast repeating patterns. These examples illustrate the extremes, not the frequency of each style. Open the image to inspect the original.</p>'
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
html+=f"""</table></section><h2>Reproduce the edit</h2>
<p>At vision_model.encoder.layers[11].mlp.fc2, add outer(value, key) to the weight and value × offset to the bias. Add logit_bias to the joint natural linear score. The raw edit keeps the original head. All settings were checked against direct weight edits on four images. Maximum baseline SigLIP final-tap discrepancy was {data['err'].max():.6f} logits.</p>
<p>The key compares mean hidden activations on misses with confident keepers or passes matched by original score. The whitened variant applies the inverse regularized covariance. The first 24 edits center keys on passes. After all 24 reduced selection hits, a follow-up tested 32 edits centered halfway between the two keeper group means with both signs. Both rounds use unit standard deviation on the construction set. These reused benchmarks are exploratory. The value points toward confident keepers in the residual stream or along the head weighted by the final normalization gain. Strength is a fraction of the median pooled residual norm. Sigmoid outputs have no calibration guarantee.</p>"""
(out.parent/'keeper-rank1.html').write_text(html)
