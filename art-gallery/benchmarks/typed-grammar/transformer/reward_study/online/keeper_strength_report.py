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
out=out.parent/'keeper-strength'
out.mkdir(exist_ok=True)
for h in [4]:
    z=b+a['d'][:,np.flatnonzero((a['settings']==[h,9]).all(1))[0]]
    name=f'{h if h>=0 else "–"} / 9'
    models[name+' Fixed']=z+shift(z,val,45)
    d=models[name+' Fixed']-s
    weight=expit(-4*s)
    for mode,f in [('Uniform',1.),('Confidence',1-.5*weight)]:
        for t in [.5,.625,.75,.875,1.]:
            r=s+t*f*d
            off=shift(r,val,45)
            key=f'{mode} {t:g}'
            models[key]=r+off
            fixed=s+t*f*d
            rows.append([key,f'{off:+.4f}',hits(fixed,blind),cost(fixed,blind),hits(fixed,te),cost(fixed,te),hits(models[key],val)])
z=models['Uniform 0.875']
ci=[paired(dict(Original=models['4 / 9 Fixed'],Specialists=z),y,i,cost(s,i)) for i in [blind,te]]
print(ci,rows)
publish(out,models,z-s,f"""<h1>How much of the encoder edit to retain?</h1>
<p>At 87.5% the edit kept the same number of blind hits as full strength but admitted four more false positives. A sparse black and white shape crossed upward, a flowing magenta spiral dropped out and repeated floral patterns entered as false positives. At 75% the offset alone moved blind hits from 169 to 180.</p><p>Interpolate from original logits toward the 12-group model with heads 4 and 9 removed from blocks 11 and 12. Uniform uses the stated fraction of the selection-adjusted change. Confidence multiplies it by 1 − 0.5 × sigmoid(−4 × original logit). Before adjustment shows interpolation alone. The second table restores 45 selection false positives for each setting.</p>
<p>Primary comparison 87.5% uniform versus full strength. Paired 95% intervals for the difference in hits at equal cost are {ci[0]} blind and {ci[1]} survey. The original head saw selection images. Heads and strengths reflect reused reviews. Equal FP and bias-only comparisons are retrospective. Hard hits started below 26.9%.</p>
<h2>Before further adjustment</h2>"""+table(['Rule','Added offset','Blind hits','FP','Survey hits','FP','Adjusted selection hits'],rows)+"""<h2>After adjustment</h2>""")
