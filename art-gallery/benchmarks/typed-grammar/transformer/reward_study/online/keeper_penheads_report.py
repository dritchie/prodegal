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
for (j,k),d in zip(a['settings'],a['d'].T):
    name=f'{j if j>=0 else "–"} / {k if k>=0 else "–"}'
    r=s+d
    z=r+shift(r,val,45)
    models[name]=b+d+shift(b+d,val,45)
    rows.append([name,hits(models[name],val),hits(z,blind),cost(z,blind),at(z,blind,187),hits(z,te),cost(z,te),at(z,te,45)])
primary='9 / 9'
z=models[primary]
ci=[paired(dict(Original=models['– / 9'],Specialists=z),y,i,cost(s,i)) for i in [blind,te]]
print(ci)
publish(out,models,z-s,f"""<h1>Removing heads across two blocks</h1>
<p>Removing head 9 twice tied the previous matched-cost result and lost three hits at 50%. The recovered cloudlike forms contrast with lost radial compositions and a turquoise wash. New false positives include repeated floral motifs. The exploratory 7 / 9 combination reached 187 hits only after retrospective threshold adjustment.</p><p>Each row lists the removed head in blocks 11 and 12 respectively. A dash leaves that block unchanged. The edit zeros the selected head’s input to the output projection, then recomputes both affected feature taps. The primary test removes index 9 in both blocks. Identical indices need not represent the same function.</p>
<p>Offsets target 45 selection false positives. The original head saw selection images. Equal FP and bias-only comparisons use evaluation labels retrospectively. Reviews have been reused. Hard hits started below 26.9%.</p>
<h2>Encoder edits alone</h2><p>Selection hits refer to the combined model below.</p>"""+table(['11 / 12','Selection','Blind hits','FP','Equal','Survey hits','FP','Equal'],rows)+f"""
<h2>With 12-group correction</h2><p>The original row remains unchanged. Paired 95% intervals for 9 / 9 versus final removal alone with groups at equal cost are {ci[0]} blind and {ci[1]} survey.</p>""")
