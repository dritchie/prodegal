from keeper_opbias_report import *
from keeper_opaudit import attach
out=out.parent/'keeper-reversal'
out.mkdir(exist_ok=True)
v=enc['parts'][:,7]
res=v-v[val].mean()-(s-s[val].mean())*np.cov(v[val],s[val])[0,1]/np.var(s[val],ddof=1)
res=np.clip(res/res[val].std(),-2,2)
base=anchor.copy()
base[base>0]*=np.exp(-.25*res[base>0])
models={'Original':s,'Peak agree':anchor,'Block 10':base}
neg=val[~y[val]]
k=cost(base,val)
x=enc['parts'].astype(float).reshape(-1,5,2)[:,[1,2,3,4,0]]
x=(x-x[val].mean(0))/x[val].std(0)
g=x[:,:,0]-x[:,:,1]
cross=np.maximum(0,-g[:,:-1]*g[:,1:])**.5
for name,d in [('Reversal',cross.mean(1)),('Late',cross[:,2:].mean(1)),('Persistent',abs(g.mean(1))),('Swing',np.abs(np.diff(g,axis=1)).max(1))]:
    r=np.clip((d-d[val].mean())/d[val].std(),0,3)
    for strength in [0,.08]:
        raw=base-strength*r
        offset=np.sort(raw[neg])[::-1][k-1:k+1].mean() if strength else 0
        z=raw-offset
        z[z>0]*=np.exp(-.25*r[z>0])
        assert cost(z,val)==k and np.isfinite(z).all()
        models[f'{name} {strength:g}']=z
primary='Reversal 0.08'
intro="""<h1>Does encoder disagreement reverse across layers?</h1>
<p>Standardize cached contributions separately on selection. Compare TIPS minus SigLIP at blocks 4, 8, 10, 11 and final. Reversal averages the geometric mean of absolute gaps when adjacent gaps change sign, counting other transitions as zero. Late uses the last two transitions. Persistent measures the absolute average signed gap. Swing takes the largest adjacent change in gap magnitude and direction.</p>
<p>Standardize each statistic on selection and clip to [0,3]. Subtract 0 or 0.08 logits per unit from Block 10 with an offset preserving selection false positives, then multiply positive logits by exp(−0.25 × statistic). Crossings use Reversal 0.08. The exploratory top-five comparison uses Persistent 0. Original head saw selection. Repeated reviews informed choices. Uncalibrated scores. Equal FP and bias-only are retrospective. Hard hits started below 26.9%.</p>"""
for title,i in [('Early',np.arange(1500)),('Late',np.arange(1500,3000))]:
    rows=[]
    for name,z in models.items():
        top=i[np.argsort(-z[blind[i]])[:25]]
        rows.append([name,keep[top].sum(),*[ops[key][top].sum() for key in ['relief treatment','symmetry']]])
    intro+=f'<h2>{title} top 25</h2>'+table(['Model','Hits','Paint','Symmetry'],rows)
publish(out,models,models[primary]-s,intro)
attach(out,models,"Persistent 0")
