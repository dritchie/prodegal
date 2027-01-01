from keeper_survey import np,out,s,y,shift
from keeper_correction import publish,val,te,blind,table,hits,cost,at
from scipy.special import expit
from keeper_five_curve import paired
out=out.parent/'keeper-mlpcut'
q=np.load(out.parent/'keeper-within/scores.npz')
np.testing.assert_array_equal(q['ev'],np.r_[val,te,blind])
b=s.astype(float).copy()
b[q['ev']]+=q['twelve']-q['plain']
a=np.load(out/'scores.npz')
assert np.isfinite(a['d']).all() and not a['d'][:,0].any()
assert abs(a['e']).max()<.1
models={'Original':s}
rows=[]
for name,d in zip(a['settings'][1:],a['d'].T[1:]):
    r=s+d
    models[name]=r+shift(r,val,45)
    g=b+d+shift(b+d,val,45)
    rows.append([name,hits(r,blind),cost(r,blind),hits(g,blind),cost(g,blind),at(g,blind,187),hits(g,te),cost(g,te),at(g,te,45)])
z=models['negative_64']
ci=[paired(dict(Original=models['random_64'],Specialists=z),y,i,cost(s,i)) for i in [blind,te]]
print(ci,rows)
publish(out,models,z-s,f"""<h1>Suppressing final MLP channels</h1>
<p>Negative 64 gained five blind keepers without losing any, leaving the middle row empty. Recoveries include sweeping bands and soft pink forms. New false positives include diffuse grey noise and dense concentric textures. The equal-cost advantage over random suppression is uncertain.</p><p>Zero 16, 64 or 256 input columns of the final SigLIP MLP output projection. Rank columns by dot product with the mean-centered final readout scaled by post-normalization gains. Negative and positive take opposite extremes. Large uses column norm. Random uses one fixed permutation. Alignment approximates direction and ignores activation frequency and nonlinear normalization.</p>
<p>Primary comparison negative 64 versus random 64. Paired 95% intervals for extra equal-cost hits are {ci[0]} blind and {ci[1]} survey. Selection offsets target 45 false positives. The original head saw selection images. Equal FP and bias-only comparisons are retrospective on reused reviews. Hard hits started below 26.9%.</p>
<h2>Raw edit and combination with 12 groups</h2><p>Raw uses no offset. Remaining columns include the group adjustment and selection offset.</p>"""+table(['Edit','Raw hits','FP','Blind','FP','Equal','Survey','FP','Equal'],rows)+"""<h2>Selection-adjusted edits alone</h2>""")
