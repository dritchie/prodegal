from keeper_survey import np,out,s,y,shift
from keeper_correction import publish,val,te,blind,table,hits,cost,at
from scipy.special import expit
from keeper_five_curve import paired
out=out.parent/'keeper-jointcut'
q=np.load(out.parent/'keeper-within/scores.npz')
np.testing.assert_array_equal(q['ev'],np.r_[val,te,blind])
b=s.astype(float).copy()
b[q['ev']]+=q['twelve']-q['plain']
a=np.load(out/'scores.npz')
assert np.isfinite(a['d']).all() and not a['d'][:,0].any()
assert abs(a['e']).max()<.1
old=np.load(out.parent/'keeper-penheads/scores.npz')
mlp=np.load(out.parent/'keeper-stablecut/scores.npz')
np.testing.assert_allclose(a['d'][:,[1,2]],mlp['d'][:,[3,1]],atol=.001)
models={'Original':s}
rows=[]
for (j,k,t),d in zip(a['settings'],a['d'].T):
    h=old['d'][:,np.flatnonzero((old['settings']==[j,k]).all(1)).item()]
    if not t:np.testing.assert_allclose(d,h,atol=.001)
    name=({-1:'Final',4:'4/9',7:'7/9'}[j] if k==9 else 'None')+{0:' Base',1:' Reverse',-1:' Forward'}[t]
    r=s+d
    r+=shift(r,val,45)
    g=b+d
    models[name]=g+shift(g,val,45)
    rows.append([name,hits(r,blind),cost(r,blind),at(r,blind,187),hits(r,te),cost(r,te),at(r,te,45)])
z=models['4/9 Reverse']
ci=[paired(dict(Original=models['4/9 Base'],Specialists=z),y,i,cost(s,i)) for i in [blind,te]]
print(ci,rows)
publish(out,models,z-s,f"""<h1>Joint attention and MLP edits</h1>
<p>4/9 Reverse preserved equal-cost blind coverage but lost 11 hits at the fixed cutoff versus 4/9 Base. Relative to the original it recovered an angular lattice, lost a turquoise wash and admitted several repetitive radial motifs.</p><p>Remove the specified heads in blocks 11 and 12, then apply the eight stable channel gains to the resulting final MLP activations in the same forward pass. Final removes only head 9 in block 12. Reverse repeats the previous eight-channel edit. Forward swaps the gains. Base leaves the MLP intact. Standalone edits reproduce the prior sweeps.</p>
<p>Primary test 4/9 Reverse with groups versus 4/9 Base with groups. Paired 95% intervals for extra equal-cost hits are {ci[0]} blind and {ci[1]} survey. All edited models use offsets targeting 45 selection false positives. The original head saw selection images and edit choices reflect reused reviews. Equal FP and bias-only comparisons are retrospective. Hard hits started below 26.9%.</p>
<h2>Without groups</h2>"""+table(['Edit','Blind hits','FP','Equal','Survey hits','FP','Equal'],rows)+"""<h2>With 12 groups</h2><p>Original remains unchanged.</p>""")
