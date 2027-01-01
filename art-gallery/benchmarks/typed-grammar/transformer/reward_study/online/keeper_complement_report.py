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
out=out.parent/'keeper-complement'
out.mkdir(exist_ok=True)
qs=np.load(out.parent/'keeper-queryscale/scores.npz')
sharp=qs['d'][:,np.flatnonzero((qs['settings']==[2,2]).all(1)).item()]
one=prior['d'][:,2]
assert np.isfinite(sharp).all()
for h in [4,7]:
    base=b+a['d'][:,np.flatnonzero((a['settings']==[h,9]).all(1)).item()]
    for mode,d in [('Base',0),('Head 1',one),('Sharper',sharp),('Mean',(one+sharp)/2),('Half mean',(one+sharp)/4),('Opposite',-(one+sharp)/2)]:
        z=base+d
        key=f'{h}/9 {mode}'
        models[key]=z+shift(z,val,45)
        r=z+shift(base,val,45)
        rows.append([key,hits(r,blind),cost(r,blind),hits(r,te),cost(r,te)])
z=models['4/9 Mean']
ci=[paired(dict(Original=models['4/9 Base'],Specialists=z),y,i,cost(s,i)) for i in [blind,te]]
print(ci)
publish(out,models,z-s,f"""<h1>Combining complementary encoder edits</h1>
<p>The 4/9 mean gained one survey hit but lost twelve blind hits versus its base. Relative to the original it recovered a sharply defined angular lattice, lost a turquoise wash and admitted repeating floral textures and a radial burst.</p><p>The base uses 12 groups with the named heads removed in blocks 11 and 12. Add the separate logit change from removing final head 1, doubling query projections in both blocks, or their mean. Half mean halves that contribution and Opposite reverses its sign. This combines separate forward passes. The primary comparison is 4/9 Mean versus 4/9 Base.</p>
<p>Paired 95% intervals for extra equal-cost hits are {ci[0]} blind and {ci[1]} survey. These edits were chosen using earlier evaluations. Selection images were seen by the original head. Hard hits started below 26.9%. Bias-only and equal FP comparisons are retrospective.</p>
<h2>With the base offset held fixed</h2>"""+table(['Variant','Blind hits','FP','Survey hits','FP'],rows)+"""<h2>After targeting 45 selection false positives</h2>""")
