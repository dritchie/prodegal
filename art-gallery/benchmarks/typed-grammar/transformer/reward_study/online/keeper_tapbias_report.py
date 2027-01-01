from keeper_opbias_report import *
from keeper_opaudit import attach
out=out.parent/'keeper-tapbias'
out.mkdir(exist_ok=True)
x=enc['parts']
names=[f'{e} {d}' for d in ['final','4','8','10','11'] for e in ['TIPS','SigLIP']]
models={'Original':s,'Peak agree':anchor}
rows=[]
for key in ['relief treatment','symmetry','dihedral','wallpaper','mirrorY']:
    m=ops[key]
    d=x[blind[keep&m]].mean(0)-x[blind[keep&~m]].mean(0)
    rows.append([key,*[f'{v:+.3f}' for v in d]])
for name,idx in [('SigLIP 10',[7]),('TIPS final',[0]),('SigLIP 8',[5]),('SigLIP late',[7,9]),('Joint',[0,7,9]),('Early control',[2,3])]:
    v=x[:,idx].sum(1)
    residual=v-v[val].mean()-((s-s[val].mean())*np.cov(v[val],s[val])[0,1]/np.var(s[val],ddof=1))
    residual/=residual[val].std()
    for sign in [1,-1]:
        z=anchor.copy()
        pos=z>0
        z[pos]*=np.exp(-sign*.25*np.clip(residual[pos],-2,2))
        assert np.array_equal(z>=0,anchor>=0)
        models[name+(' down' if sign==1 else ' up')]=z
primary='SigLIP 10 down'
z=models[primary]
publish(out,models,z-s,"""<h1>Which layers favor relief and symmetry?</h1>
<p>Reducing excess block 10 evidence lowered top-50 symmetry from 64% to 52% while retaining 33 keepers. Relief paint fell from 76% to 74%. A soft violet arc and a textured blue field entered the top five, but a concentric triangle still ranked first.</p><p>Mean original logit contribution among human keepers with each node minus those without it. These are associations. Operations overlap and scores come from the original linear readout.</p>"""+table(['Operation',*names],rows)+"""
<p>For each cached layer contribution, subtract its linear dependence on the original logit using selection statistics. Down scales positive challenger logits by exp(−0.25 × standardized residual), clipped to ±2 before scaling. Up reverses the sign. No graph inputs are used for scoring. The primary test reduces excess SigLIP block 10 evidence. All 50% decisions are preserved. The original head saw selection images. Reviews informed layer choices. Scores are uncalibrated and equal FP and bias-only counts are retrospective. Hard hits started below 26.9%.</p>""")
attach(out,models,primary)
for name,z in models.items():
    print(name,summary(z)[1],hits(z,te),cost(z,te),at(z,blind,187))
