from keeper_survey import np,out,s,y,shift
from keeper_correction import publish,val,te,blind,table,hits,cost,at
from scipy.special import expit
from keeper_five_curve import paired
out=out.parent/'keeper-penheads'
q=np.load(out.parent/'keeper-within/scores.npz')
np.testing.assert_array_equal(q['ev'],np.r_[val,te,blind])
b=s.astype(float).copy()
b[q['ev']]+=q['twelve']-q['plain']
a=np.load(out/'scores.npz')
assert np.isfinite(a['d']).all() and not a['d'][:,0].any()
assert abs(a['e']).max()<.1
prior=np.load(out.parent/'keeper-headcut/scores.npz')
np.testing.assert_allclose(a['d'][:,1],prior['d'][:,10],atol=.001)
models={'Original':s}
rows=[]
out=out.parent/'keeper-confidence'
out.mkdir(exist_ok=True)
for h in [7,4,-1]:
    z=b+a['d'][:,np.flatnonzero((a['settings']==[h,9]).all(1))[0]]
    name=f'{h if h>=0 else "–"} / 9'
    models[name+' Fixed']=z+shift(z,val,45)
    d=models[name+' Fixed']-s
    weight=expit(-4*s)
    for mode,w in [('Rescue',.5+.5*weight),('Reverse',1-.5*weight),('Uniform',.75),('Strong',weight)]:
        r=s+w*d
        off=shift(r,val,45)
        models[name+' '+mode]=r+off
        rows.append([name,mode,f'{off:+.4f}',hits(r,blind),cost(r,blind),hits(r,te),cost(r,te)])
z=models['4 / 9 Rescue']
ci=[paired(dict(Original=models['4 / 9 Fixed'],Specialists=z),y,i,cost(s,i)) for i in [blind,te]]
print(ci)
publish(out,models,z-s,f"""<h1>Per-image confidence weighting</h1>
<p>Reverse recovered 16 blind keepers and lost four for heads 4 / 9, but weakened equal-cost survey coverage. The primary Rescue review shows a recovered angular lattice, lost flowing magenta forms, and newly accepted blurry and repetitive textures.</p><p>Start with each two-block edit and 12-group correction adjusted to 45 selection false positives. Apply a fraction of its change to the original logit. Rescue uses half plus half of sigmoid(−4 × original logit), so lower-scoring images receive more of the edit. Reverse flips this rule. Uniform applies 75% throughout. Strong uses the sigmoid alone. All operate on one image at a time.</p>
<p>Primary comparison 4 / 9 Rescue versus 4 / 9 Fixed. Paired 95% intervals for additional equal-cost hits are {ci[0]} blind and {ci[1]} survey. The original head saw selection images and the heads were chosen on reused reviews.</p>
<h2>Before further adjustment</h2>"""+table(['Heads','Rule','Added offset','Blind hits','FP','Survey hits','FP'],rows)+"""
<h2>After restoring 45 selection false positives</h2><p>Equal FP and bias-only comparisons use evaluation labels retrospectively. Hard hits started below 26.9%.</p>""")
