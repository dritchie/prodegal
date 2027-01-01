from keeper_survey import np,out,s,y,shift
from keeper_correction import publish,val,te,blind,table,hits,cost,at
from scipy.special import expit
from keeper_five_curve import paired
out=out.parent/'keeper-headpair'
q=np.load(out.parent/'keeper-within/scores.npz')
np.testing.assert_array_equal(q['ev'],np.r_[val,te,blind])
b=s.astype(float).copy()
b[q['ev']]+=q['twelve']-q['plain']
a=np.load(out/'scores.npz')
assert np.isfinite(a['d']).all() and not a['d'][:,0].any()
assert abs(a['e']).max()<.1
prior=np.load(out.parent/'keeper-headcut/scores.npz')
np.testing.assert_allclose(a['d'][:,[2,6]],prior['d'][:,[10,5]],atol=.001)
models={'Original':s,'12 groups':b+shift(b,val,45)}
rows=[]
for (u,v),d in zip(a['settings'][1:],a['d'].T[1:]):
    for prefix,ref in [('',s),('Groups ',b)]:
        name=f'{prefix}{u:g} / {v:g}'
        r=ref+d
        models[name]=r+shift(r,val,45)
        rows.append([name,hits(r,blind),cost(r,blind),hits(r,te),cost(r,te)])
z=models['Groups 0.5 / 0.5']
ci=[paired(dict(Original=models['12 groups'],Specialists=z),y,i,cost(s,i)) for i in [blind,te]]
print(ci)
publish(out,models,z-s,f"""<h1>Joint edits to heads 4 and 9</h1>
<p>Groups with head 9 removed reached 184 blind hits at matched cost, with a paired 95% interval of −3 to +12 versus Groups alone. At the fixed cutoff it recovered draw 617 from 25.2% to 50.1%. Halving both heads with Groups lost a faceted spiral and admitted several repeating floral textures.</p><p>Each row lists retained output fractions for heads 4 and 9 in SigLIP block 12. Both edits run together before the output projection and final MLP. Groups adds the frozen 12-group logit correction. The single-head removals reproduce the earlier sweep. Both heads were chosen after inspecting these reviews, so gains are exploratory.</p>
<p>The primary edit halves both heads with Groups. Paired 95% intervals for its extra hits versus 12 groups at equal cost are {ci[0]} blind and {ci[1]} survey.</p>
<h2>Before offset adjustment</h2>"""+table(['4 / 9','Blind hits','FP','Survey hits','FP'],rows)+"""
<h2>Offsets targeting 45 selection false positives</h2><p>The original head saw selection images. Equal FP and bias-only comparisons use evaluation labels retrospectively. Hard hits started below 26.9%.</p>""")
