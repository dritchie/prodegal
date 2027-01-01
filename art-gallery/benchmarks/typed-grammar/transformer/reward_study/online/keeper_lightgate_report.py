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
out=out.parent/'keeper-lightgate'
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
light=np.load(out/'scores.npz')
np.testing.assert_array_equal(light['ev'],q['ev'])
mean,std,bright=light['x'].T
assert len(mean)==len(s) and np.isfinite(light['x']).all()
for label,mask in [('All',np.ones_like(low)),('Highlights',bright>=.25),('Mean',mean>=.1),('Contrast',std>=.08),('Either',(bright>=.25)|(std>=.08))]:
    delta=np.where(low&mask,np.maximum(group,0),0)
    reject=v[~y[v]&(delta[v]>0)&(leader[v]<0)]
    ratio=np.sort(-leader[reject]/delta[reject])
    for budget in (5,10,20):
        gain=ratio[budget-1:budget+1].mean()
        z=leader+gain*delta
        name=f'{label} {budget}'
        models[name]=z
        rows.append([name,f'{gain:.2f}',*[x for i in (val,blind,te) for x in (hits(z,i)-hits(leader,i),cost(z,i)-cost(leader,i))]])
print(rows)
z=models['Highlights 5']
publish(out,models,z-s,f"""<h1>Screening low-light rescues</h1>
<p>Highlights 5 retained both radial keepers and avoided the two additional dark blind rejects. Repeated floral false positives and a lost faceted spiral remain. The survey gained four false positives without an extra hit versus Leader.</p><p>Only amplify the positive group correction below 26.9% original probability. Require a 95th percentile grayscale value of 0.25, mean of 0.10, or standard deviation of 0.08 on a 224-pixel image. Either accepts highlights or contrast. All repeats the unrestricted rule. Each gain targets the stated number of extra selection false positives.</p>
<p>Primary comparison Highlights 5 versus All 5. The filters were motivated by reviewed failures and can discard valid dark artwork. Scores are uncalibrated. The original head saw selection images. Equal FP and bias-only comparisons are retrospective.</p><h2>Additional hits and false positives versus leader</h2>"""+table(['Rule','Gain','Selection','FP','Blind','FP','Survey','FP'],rows))
