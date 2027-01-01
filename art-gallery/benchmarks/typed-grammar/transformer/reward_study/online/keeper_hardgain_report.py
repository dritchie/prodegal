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
from keeper_survey import labs
out=out.parent/'keeper-hardgain'
out.mkdir(exist_ok=True)
base=b+a['d'][:,np.flatnonzero((a['settings']==[7,9]).all(1)).item()]
anchor=base+t['d'][:,-1]
r=base+t['d'][:,2]
def offsets(i):
    scale=(~y[i]).sum()/(~y[val]).sum()
    x,z=[np.sort(v[i[~y[i]]])[::-1].astype(float) for v in [s,anchor]]
    k=round(45*scale)
    d=x-z
    ans=[d[k-1:k+1].mean()]
    for width in [4,10]:
        dist=abs(np.arange(len(d))+.5-k)/(width*scale)
        keep=dist<1
        v=d[keep]
        w=1-dist[keep]
        order=np.argsort(v)
        med=v[order[np.searchsorted(np.cumsum(w[order]),w.sum()/2)]]
        mad=np.median(abs(v-np.median(v)))
        ans.extend([np.average(v,weights=w),med,np.average(np.clip(v,med-2*mad,med+2*mad),weights=w)])
    return ans
leader=r+offsets(val)[-2]
models['Leader']=leader
low=s< -1
v=val[low[val]]
def centered(d):return d-np.median(d[v])
sig=centered(base-b)
tips=centered(t['d'][:,2])
both=sig+tips
group=centered(b-s)
assert hits(leader,blind)==185 and cost(leader,blind)==182
for label,delta in [('Combined',both),('SigLIP',sig),('TIPS',tips),('Group',group),('All',group+both),('Agreement',np.minimum(sig,tips))]:
    for budget in [2,5]:
        reject=v[~y[v]]
        ratio=np.where(delta[reject]>0,-leader[reject]/np.maximum(delta[reject],1e-12),np.inf)
        threshold=np.sort(ratio[ratio>0])
        gain=threshold[budget-1:budget+1].mean()
        assert np.isfinite(gain)
        z=leader+np.where(low,gain*np.maximum(delta,0),0)
        name=f'{label} {budget}'
        models[name]=z
        rows.append([name,f'{gain:.2f}',*[x for i in (val,blind,te) for x in (hits(z,i)-hits(leader,i),cost(z,i)-cost(leader,i))]])
print(rows)
z=models['Group 5']
publish(out,models,z-s,f"""<h1>Can encoder changes identify hard misses?</h1>
<p>Group 5 rescued two blind keepers with repeating radial designs and admitted two dark, low-contrast rejects. Survey false positives rose by five without an extra hit.</p><p>Start with the weighted-median leader. For original probabilities below 26.9%, add a multiple of the positive logit change from each encoder edit relative to its median on low-scoring selection images. Combined sums the centered effects. Agreement takes the smaller. Group uses the 12-group correction alone and All adds it to Combined. Gains target two or five additional selection false positives. These extrapolated scores are experimental and uncalibrated.</p>
<p>Primary comparison Combined 5. Visuals show the exploratory Group 5 result. The original head saw selection images. Reviews informed edit choice. Equal FP and bias-only counts are retrospective.</p><h2>Additional hits and false positives versus leader</h2>"""+table(['Signal','Gain','Selection','FP','Blind','FP','Survey','FP'],rows))
