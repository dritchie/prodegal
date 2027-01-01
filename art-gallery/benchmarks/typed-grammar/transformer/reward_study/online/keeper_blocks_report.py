"""Evaluate frozen edits on survey and blind votes after keeper_blocks.sh."""
from keeper_survey import np,expit,out,tr,te,y,s,cost,shift,m
from PIL import Image
import json

out=out.parent/'keeper-blocks'
data=np.load(out/'scores.npz')
grid=data['settings']
delta=data['d']
assert delta.shape==(len(y),len(grid)) and not delta[:,0].any()
blind=np.arange(len(y)-3000,len(y))
def hits(z,i):
    return int(np.sum((z[i]>=0)&y[i]))
def describe(k):
    j,a,b=grid[k]
    return f'Block {int(j)+1} · attention ×{a:g} · MLP ×{b:g}' if k else 'Original'
def select(n):
    choices=[]
    for k,d in enumerate(delta.T):
        z=s+d
        bias=0 if n is None else shift(z,tr,n)
        choices.append((hits(z+bias,tr),-cost(z+bias,tr),-k,bias))
    _,_,idx,b=max(choices)
    return -idx,b
models={'Original':(0,0),'Raw':select(None),'Matched':select(cost(s,tr)),'Double':select(2*cost(s,tr))}
def recipe(k,bias):
    j,a,b=grid[k]
    return dict(layer_index=int(j),out_proj=float(a),fc2=float(b),logit_bias=float(bias))
(out/'edits.json').write_text(json.dumps({name:recipe(*v) for name,v in models.items()},indent=2))
html="""<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1"><title>Inside SigLIP</title>
<style>body{margin:5vw auto;padding:0 4%;max-width:1000px;background:#15191b;color:#ede9e1;font:16px/1.55 system-ui}h1{font:48px Georgia;margin:12px 0}h2{margin-top:40px}small,a{color:#91dcca}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}td,th{padding:9px;text-align:right;border-bottom:1px solid #384042}td:first-child,th:first-child{text-align:left}section{overflow:auto}article{display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:14px}img{width:100%;display:block}p{max-width:78ch}</style>
<small>KEEPER STUDY &nbsp; / &nbsp; <a href="keeper-gain.html">PREVIOUS SWEEP</a></small>
<h1>Inside SigLIP</h1>
<p>How many human keepers cross 50% when we scale attention and MLP weights? Raw keeps the original intercept. Matched and Double target the original or twice the original training false positives by shifting the intercept. All choices maximize hits on 21,725 training examples, breaking ties by fewer false positives.</p>
<p>Bias-only hits use the unedited ranking at the same number of false positives on each evaluation set. This retrospective control uses evaluation labels. Near counts keepers within 0.01 logit units of the decision boundary.</p>"""
for name,(k,b) in models.items():
    print(name,describe(k),b)
    if name!='Original':html+=f'<div><b>{name}</b> — {describe(k)} · bias {b:+.4f}</div>'
verified=out/'verified.json'
if verified.exists():
    for name,(ix,d) in json.loads(verified.read_text()).items():
        k,b=models[name]
        ix=np.array(ix,dtype=int)
        expected=np.r_[te,blind]
        assert np.array_equal(ix,expected[np.abs(s[expected]+delta[expected,k]+b)<.025])
        changes=np.sum((s[ix]+delta[ix,k]+b>=0)!=(s[ix]+d+b>=0))
        err=np.max(np.abs(delta[ix,k]-d),initial=0)
        print('FP32',name,changes,err)
        html+=f'<div>{name} · {len(ix)} full-precision checks · {changes} corrected calls · maximum difference {err:.4f}</div>'
    for name,(ix,d) in json.loads(verified.read_text()).items():
        delta[np.array(ix,dtype=int),models[name][0]]=d
    html+='<p>For each selected model, we applied the weight edits directly in full precision for all survey holdout and blind decisions within 0.025 logits of 50%. Tables include those corrections.</p>'
for title,i in [('Survey holdout',te),('Blind reviews combined',blind),('Blind · 1750–3620',blind[:1500]),('Blind · 6000',blind[1500:]),('Training',tr)]:
    p=i[y[i]]
    html+=f'<h2>{title}</h2>{len(p):,} keepers · {len(i)-len(p):,} passes<section><table><tr><th>Model<th>Hits<th>Recovered<th>Lost<th>False positives<th>Precision<th>Bias-only hits<th>Near</tr>'
    for name,(k,b) in models.items():
        z=s+delta[:,k]+b
        hit=z[p]>=0
        fp=cost(z,i)
        vals=[hit.sum(),sum(hit&(s[p]<0)),sum(~hit&(s[p]>=0)),fp,f'{hit.sum()/(hit.sum()+fp):.1%}',hits(s+shift(s,i,fp),i),sum(abs(z[p])<.01)]
        print(title,name,*vals)
        html+=f'<tr><td>{name}'+''.join(f'<td>{v}' for v in vals)+'</tr>'
    html+='</table></section>'
html+='<h2>Raw edit · Blind 6000</h2><p>Largest changes in each group among archived reviews. Open the image to inspect the original.</p>'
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
html+='<h2>All unadjusted settings</h2><section><table><tr><th>Weights<th>Train hits<th>Survey hits<th>Survey FP<th>Blind hits<th>Blind FP</tr>'
for k,d in enumerate(delta.T):
    u=s+d
    html+=f'<tr><td>{describe(k)}<td>{hits(u,tr)}<td>{hits(u,te)}<td>{cost(u,te)}<td>{hits(u,blind)}<td>{cost(u,blind)}</tr>'
html+=f"""</table></section><h2>Implementation</h2>
<p>Scale both weight and bias of self_attn.out_proj and mlp.fc2 in one block at a time. The edited residual stream flows through all remaining layers and affected feature taps. TIPS and the joint natural linear head stay fixed. <a href="keeper-blocks/edits.json">Download settings (zero-based indices)</a>.</p>
<p>Mixed-precision score changes are added to the saved full-precision baseline. Maximum absolute baseline discrepancy across 30,088 draws was {abs(data['e']).max():.5f} logits. Sigmoid scores may be miscalibrated.</p>"""
(out.parent/'keeper-blocks.html').write_text(html)
