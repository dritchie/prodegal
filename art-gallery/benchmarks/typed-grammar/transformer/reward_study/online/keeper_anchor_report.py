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
out=out.parent/'keeper-anchor'
out.mkdir(exist_ok=True)
for h in [7,4,-1]:
    z=b+a['d'][:,np.flatnonzero((a['settings']==[h,9]).all(1))[0]]
    name=f'{h if h>=0 else "–"} / 9'
    models[name+' Fixed']=z+shift(z,val,45)
    from scipy.special import ndtr
    from scipy.optimize import brentq
    for width in [.1,.5,1.,2.]:
        target=ndtr(s[val]/width).sum()
        offset=brentq(lambda t:ndtr((z[val]+t)/width).sum()-target,-20,20)
        models[f'{name} · {width:g}']=z+offset
        rows.append([name,width,f'{offset:+.4f}',hits(z+offset,val),cost(z+offset,val)])
z=models['4 / 9 · 0.5']
ci=[paired(dict(Original=s,Specialists=z),y,i,cost(s,i)) for i in [blind,te]]
print(ci)
publish(out,models,z-s,f"""<h1>One fixed offset per encoder edit</h1>
<p>All smoothing widths reduced blind coverage. The primary edit recovered six, including a concentric hexagonal pattern, but lost 26 including a turquoise wash and flowing black contours. New false positives included a blurred glow and repeating floral shapes.</p><p>Use only the 3,596 selection images as a reference. Smooth each model’s logit distribution with a Gaussian and match the original fraction above zero by shifting the edited logits. Width is in logit units. Freeze the offset for all images. Fixed repeats the previous selection target of 45 false positives. All edits include the 12-group correction.</p>
<p>Primary test 4 / 9 at width 0.5. Paired 95% intervals versus the original at matched cost are {ci[0]} blind and {ci[1]} survey. Each width preserves ranking within an edit. The original head saw selection images. Head choice reflects earlier reviews. Matching the reference does not guarantee probability calibration. Equal FP and bias-only counts are retrospective. Hard hits started below 26.9%.</p>"""+table(['Heads','Width','Offset','Selection hits','FP'],rows))
