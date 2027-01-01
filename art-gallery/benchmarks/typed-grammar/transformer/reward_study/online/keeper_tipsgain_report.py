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
out=out.parent/'keeper-tipsgain'
out.mkdir(exist_ok=True)
t=np.load(out/'scores.npz')
np.testing.assert_array_equal(t['settings'],[1,.75,.5,.25,0])
assert np.isfinite(t['d']).all() and abs(t['e']).max()<.1
np.testing.assert_allclose(t['d'][:,-1],np.load(out.parent/'keeper-tipscut/scores.npz')['d'][:,6],atol=.001)
for j in [7,4]:
    sig=a['d'][:,np.flatnonzero((a['settings']==[j,9]).all(1)).item()]
    offset=shift(b+sig+t['d'][:,-1],val,45)
    for strength,d in zip(t['settings'],t['d'].T):
        name=f'{j}/9 · {strength:.0%}'
        r=b+sig+d
        models[name]=r+shift(r,val,45)
        z=r+offset
        rows.append([name,hits(z,blind),cost(z,blind),at(s,blind,cost(z,blind)),hits(z,blind[s[blind]<-1]),hits(z,te),cost(z,te),hits(models[name],val)])
z=models['7/9 · 50%']
ci=[paired(dict(Original=models['7/9 · 0%'],Specialists=z),y,i,cost(s,i)) for i in [blind,te]]
print(ci,rows)
publish(out,models,z-s,f"""<h1>Partial suppression of TIPS head 5</h1>
<p>With the full-removal offset held fixed, retaining 75% reached 187 blind hits and retaining 50% reached 185 at the original false-positive count. The adjusted 50% review shows recovered teal clouds, a lost faceted spiral and new repetitive floral false positives.</p><p>Percentages are retained output projection strengths. Zero removes the head entirely. Each strength uses a fresh final block calculation. The zero endpoint reproduces the previous removal sweep. Keep the indicated SigLIP head removals and frozen 12-group correction throughout.</p>
<p>Primary comparison 7/9 at 50% versus 0% retained. Paired 95% intervals for extra equal-cost hits are {ci[0]} blind and {ci[1]} survey. These reviews informed model choices. The original head saw selection images. Hard hits started below 26.9%. Bias-only and equal FP counts are retrospective.</p>
<h2>Holding the full-removal offset fixed</h2><p>The last column gives selection hits after adjusting the offset.</p>"""+table(['Edit','Blind hits','FP','Bias only','Hard','Survey hits','FP','Selection'],rows)+"""<h2>Offsets targeting 45 selection false positives</h2>""")
