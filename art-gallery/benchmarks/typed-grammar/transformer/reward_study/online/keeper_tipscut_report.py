from keeper_survey import np,out,s,y,shift
from keeper_correction import publish,val,te,blind,table,hits,cost,at
from scipy.special import expit
from keeper_five_curve import paired
out=out.parent/'keeper-tipscut'
a=np.load(out/'scores.npz')
assert np.isfinite(a['d']).all() and not a['d'][:,0].any()
np.testing.assert_array_equal(a['settings'],np.arange(-1,12))
assert abs(a['e']).max()<.1
models={'Original':s}
rows=[]
for j,d in enumerate(a['d'].T[1:]):
    name=f'Head {j}'
    r=s+d
    models[name]=r+shift(r,val,45)
    rows.append([name,hits(models[name],val),hits(r,blind),cost(r,blind),hits(r,te),cost(r,te)])
primary=max(list(models)[1:],key=lambda n:hits(models[n],val))
z=models[primary]
ci=[paired(dict(Original=s,Specialists=z),y,i,cost(s,i)) for i in [blind,te]]
print(primary,ci,rows)
publish(out,models,z-s,f"""<h1>TIPS final attention heads</h1>

<p>Head 9 won on selection but admitted dense, swirling textures and lost a softly lit geometric gradient. Head 4 was more promising on reused evaluations, recovering three keepers on each set with no losses and one extra blind false positive.</p><p>For 448-pixel TIPS inputs, zero the 64 channels feeding the output projection from one head in block 12. Recompute the remaining block and add its score change to the original logits. Verify that replay with all heads intact reproduces the original token outputs. Head indices start at zero.</p><p>{primary} is the primary ablation, selected by maximum keeper hits at 45 selection false positives, breaking ties by lowest index. The original head saw selection images. Paired 95% intervals for the primary edit versus original at equal cost are {ci[0]} blind and {ci[1]} survey.</p>
<h2>Selection after adjustment and evaluation before adjustment</h2>"""+table(['Removed','Selection hits','Blind hits','FP','Survey hits','FP'],rows)+"""
<h2>Offsets targeting 45 selection false positives</h2><p>Equal FP and bias-only comparisons use evaluation labels retrospectively. Reviews have been reused. Hard hits started below 26.9%.</p>""")
