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
out=out.parent/'keeper-dualcut'
out.mkdir(exist_ok=True)
t=np.load(out.parent/'keeper-tipscut/scores.npz')
np.testing.assert_array_equal(t['settings'],np.arange(-1,12))
assert t['d'].shape==(len(s),13) and np.isfinite(t['d']).all()
for j,k,label in [(-1,-1,'None'),(-1,9,'Final'),(4,9,'4/9'),(7,9,'7/9')]:
    sig=a['d'][:,np.flatnonzero((a['settings']==[j,k]).all(1)).item()]
    for h in [-1,4,5,8]:
        name=f'{label} + T{h}' if h>=0 else label
        delta=sig+t['d'][:,h+1]
        r=s+delta
        r=r+shift(r,val,45)
        rows.append([name,hits(r,blind),cost(r,blind),at(r,blind,187),hits(r,te),cost(r,te),at(r,te,45),hits(r,blind[s[blind]<-1])])
        g=b+delta
        models[name]=g+shift(g,val,45)
z=models['7/9 + T5']
ci=[paired(dict(Original=models['4/9'],Specialists=models['4/9 + T4']),y,i,cost(s,i)) for i in [blind,te]]
print(ci,rows)
publish(out,models,z-s,f"""<h1>Editing both image encoders</h1>
<p>7/9 + T5 gained nine early and four late blind keepers overall. Recoveries include sculpted teal clouds and sweeping bands. A faceted spiral fell below threshold and repetitive floral motifs appeared among false positives.</p><p>Final removes SigLIP head 9 in block 12. The paired numbers identify heads removed in blocks 11 and 12. T denotes the TIPS final block head removed. The encoders contribute independently to the linear readout, so their paired logit changes add. The group correction remains frozen.</p>
<p>Visual examples show the exploratory 7/9 + T5 winner against the original. Primary comparison 4/9 + T4 versus 4/9 with groups. Paired 95% intervals for extra matched-cost hits are {ci[0]} blind and {ci[1]} survey. All edited models target 45 selection false positives. Selection was seen by the original classifier and these evaluations informed head choice. Equal FP and bias-only counts are retrospective. Hard hits started below 26.9%.</p>
<h2>Without groups</h2>"""+table(['Edit','Blind hits','FP','Equal','Survey hits','FP','Equal','Hard blind'],rows)+"""<h2>With 12 groups</h2><p>Original remains unchanged.</p>""")
