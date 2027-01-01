from keeper_survey import np,out,s,y,shift
from keeper_correction import publish,val,te,blind,table,hits,cost,at
from scipy.special import expit
from keeper_five_curve import paired
out=out.parent/'keeper-stablecut'
q=np.load(out.parent/'keeper-within/scores.npz')
np.testing.assert_array_equal(q['ev'],np.r_[val,te,blind])
b=s.astype(float).copy()
b[q['ev']]+=q['twelve']-q['plain']
a=np.load(out/'scores.npz')
assert np.isfinite(a['d']).all() and not a['d'][:,0].any()
assert abs(a['e']).max()<.1
V=a['vectors']
stable=(V.min(0)>0)|(V.max(0)<0)
print(stable.sum(),len(stable))
old=np.load(out.parent/'keeper-foldcut/scores.npz')
np.testing.assert_allclose(old['stats'],V@V.T)
r=s+old['d'][:,-1]
models={'Original':s,'Prior reverse':r+shift(r,val,45)}
for j,(name,d) in enumerate(zip(a['settings'][1:],a['d'].T[1:])):
    idx=a['indices'][j//2]
    assert (stable[np.r_[idx[:16],idx[-16:]]]==('unstable' not in name)).all()
    r=s+d
    models[name]=r+shift(r,val,45)
z=models['reverse_stable_16']
ci=[paired(dict(Original=models['reverse_unstable_16'],Specialists=z),y,i,cost(s,i)) for i in [blind,te]]
print(ci)
publish(out,models,z-s,f"""<h1>Channel stability across training families</h1>
<p>Reversing four columns at each end gained two keepers on each set at unchanged false-positive counts. The primary 16-per-end review shows a recovered soft pink form and lost magenta linework. New false positives include a vivid green ripple and a densely textured disk.</p><p>{stable.sum()} of {len(stable)} channels had the same nonzero sensitivity sign in all five normalized fold contrasts. Stable ranks these by mean signed sensitivity. Weak ranks by the smallest absolute effect across folds, retaining sign. Unstable takes the mean only for channels with inconsistent or zero signs. Prior reverse uses all channels.</p>
<p>Forward scales the top 4 or 16 columns by 1.5 and bottom columns by 0.5. Reverse swaps the factors. The primary comparison is reverse stable 16 versus reverse unstable 16. Paired 95% intervals for extra matched-cost hits are {ci[0]} blind and {ci[1]} survey. The original head saw the selection images used to target 45 false positives. Reviews were reused. Bias-only and equal FP comparisons are retrospective. Hard hits started below 26.9%.</p>""")
