from keeper_survey import np,out,s,y,shift
from keeper_correction import publish,val,te,blind,table,hits,cost,at
from scipy.special import expit
from keeper_five_curve import paired
out=out.parent/'keeper-queryscale'
a=np.load(out/'scores.npz')
assert np.isfinite(a['d']).all() and not a['d'][:,0].any()
assert abs(a['e']).max()<.1
print(abs(a['e']).max(),np.std(a['d'],0))
models={'Original':s}
rows=[]
for (u,v),d in zip(a['settings'][1:],a['d'].T[1:]):
    name=f'{u:g} × / {v:g} ×'
    z=s+d
    models[name]=z+shift(z,val,45)
    rows.append([name,hits(z,blind),cost(z,blind),hits(z,te),cost(z,te)])
z=models['0.5 × / 0.5 ×']
ci=[paired(dict(Original=s,Specialists=z),y,i,cost(s,i)) for i in [blind,te]]
print(ci)
publish(out,models,z-s,f"""<h1>SigLIP query scaling</h1>
<p>All eight edits reduced blind hits at equal cost. Halving both recovered six but lost eleven, including a faceted spiral and a sharply defined geometric cross. New false positives include diffuse magenta haze and repetitive high-frequency textures.</p><p>Scale query weights and biases in blocks 11 and 12 respectively. Halving both is the primary comparison. It spreads attention over more patches while leaving the value projections unchanged. The original model supplies all other contributions. Each edit adds the difference from a paired unedited forward pass.</p>
<h2>Before bias adjustment</h2>"""+table(['11 / 12','Blind hits','FP','Survey hits','FP'],rows)+f"""
<h2>Offsets targeting 45 selection false positives</h2>
<p>The original head saw selection images. Equal FP and bias-only comparisons use evaluation labels retrospectively. The paired 95% intervals for halving both versus original at equal cost are {ci[0]} blind and {ci[1]} survey. Reviews have been reused. Hard hits started below 26.9%.</p>""")
