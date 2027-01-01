from keeper_survey import np,out,s,y,shift
from keeper_correction import publish,val,te,blind,table,hits,cost,at
from scipy.special import expit
from keeper_five_curve import paired
out=out.parent/'keeper-headcut'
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
publish(out,models,z-s,f"""<h1>Removing individual attention heads</h1>
<p>Removing head 0 recovered five blind keepers including curved bands, lost a flowing high-contrast pattern and admitted noisy textures. Removing head 9 retained all previously found keepers in both sets, but this observation follows twelve comparisons.</p><p>In SigLIP block 12, zero the 64 channels entering the output projection from one head, equivalent to zeroing the corresponding columns. Recompute the remaining block and add its score change to the original. Head indices start at zero.</p>
<p>{primary} is the primary ablation, selected by maximum keeper hits at 45 selection false positives, breaking ties by lowest index. The original head saw selection images. Paired 95% intervals for the primary edit versus original at equal cost are {ci[0]} blind and {ci[1]} survey.</p>
<h2>Selection after adjustment and evaluation before adjustment</h2>"""+table(['Removed','Selection hits','Blind hits','FP','Survey hits','FP'],rows)+"""
<h2>Offsets targeting 45 selection false positives</h2><p>Equal FP and bias-only comparisons use evaluation labels retrospectively. Reviews have been reused. Hard hits started below 26.9%.</p>""")
