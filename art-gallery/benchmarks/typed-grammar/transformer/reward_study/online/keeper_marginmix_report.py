from keeper_opbias_report import *
from keeper_opaudit import attach
out=out.parent/'keeper-marginmix'
out.mkdir(exist_ok=True)
v=enc['parts'][:,7]
res=v-v[val].mean()-(s-s[val].mean())*np.cov(v[val],s[val])[0,1]/np.var(s[val],ddof=1)
res=np.clip(res/res[val].std(),-2,2)
base=anchor.copy()
base[base>0]*=np.exp(-.25*res[base>0])
models={'Original':s,'Peak agree':anchor,'Block 10':base}
neg=val[~y[val]]
k=cost(base,val)
for name,idx in [('Block 10',[7]),('Late',[7,9]),('Joint',[0,7,9]),('Early',[2,3])]:
    x=enc['parts'][:,idx].sum(1)
    r=x-x[val].mean()-(s-s[val].mean())*np.cov(x[val],s[val])[0,1]/np.var(s[val],ddof=1)
    r=np.clip(r/r[val].std(),0,2)
    for strength in [.1,.25]:
        fade=np.exp(-np.minimum((base/.6)**2,30))
        raw=base/fade-strength*r
        offset=np.sort(raw[neg])[::-1][k-1:k+1].mean()
        z=base-(strength*r+offset)*fade
        assert cost(z,val)==k
        models[f'{name} {strength}']=z
primary='Block 10 0.1'
intro="""<h1>Selective attenuation around 50%</h1>
<p>Reduce unusually positive cached encoder contributions near the decision boundary. Standardize residuals against original scores on selection, clip to [0,2], and subtract the weighted residual with an offset preserving selection false positives. Fade both changes with exp(−(Block 10 logit / 0.6)²). Primary uses SigLIP 10 at 0.1. Late adds SigLIP 11, Joint also includes final TIPS, Early uses both block 4 taps. Original head saw selection, repeated reviews informed choices. Uncalibrated scores. Equal FP and bias-only are retrospective. Hard hits started below 26.9%.</p>"""
for title,i in [('Early',np.arange(1500)),('Late',np.arange(1500,3000))]:
    rows=[]
    for name,z in models.items():
        top=i[np.argsort(-z[blind[i]])[:25]]
        rows.append([name,keep[top].sum(),*[ops[key][top].sum() for key in ['relief treatment','symmetry']]])
    intro+=f'<h2>{title} top 25</h2>'+table(['Model','Hits','Paint','Symmetry'],rows)
publish(out,models,models[primary]-s,intro)
attach(out,models,primary)
