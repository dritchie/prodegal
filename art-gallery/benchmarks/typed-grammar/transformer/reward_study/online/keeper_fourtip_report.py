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
delta=np.where(low&(bright>=.25),np.maximum(group,0),0)
reject=v[~y[v]&(delta[v]>0)&(leader[v]<0)]
anchor=leader+np.sort(-leader[reject]/delta[reject])[4:6].mean()*delta
models['Highlights']=anchor
out=out.parent/'keeper-focal'
a=np.load(out/'scores.npz')
np.testing.assert_array_equal(a['ev'],q['ev'])
peak,share,rms=a['x'].T
assert np.isfinite(a['x']).all()
dark=low&(bright<.25)&(anchor<0)
out=out.parent/'keeper-darkagree'
out.mkdir(exist_ok=True)
enc=np.load(out.parent/'keeper-agreement/scores.npz')
np.testing.assert_allclose(enc['s'],s,atol=.0003)
p=enc['parts'].reshape(-1,5,2).sum(1)
ref=val[dark[val]]
u=(p-p[ref].mean(0))/p[ref].std(0)
gap=np.abs(u[:,0]-u[:,1])
f=peak*share
w=1/(1+gap)
d=np.where(dark,np.maximum(peak*w,0),0)
reject=val[~y[val]&(d[val]>0)]
anchor=anchor+np.sort(-anchor[reject]/d[reject])[:2].mean()*d
models['Peak agree']=anchor
assert (hits(anchor,blind),cost(anchor,blind))==(190,186)
out=out.parent/'keeper-fourtip'
out.mkdir(exist_ok=True)
data=np.load(out/'scores.npz')
ev=data['ev']
np.testing.assert_array_equal(ev,q['ev'])
raw=data['d']
np.testing.assert_array_equal(data['settings'],np.arange(-1,12))
np.testing.assert_allclose(raw[:,0],np.load(out.parent/'keeper-fourth/scores.npz')['d'][:,0,0],atol=.001)
assert np.isfinite(raw).all()
names=[]
for h in range(12):
    key=f'Head {h}'
    names.append(key)
    z=anchor.copy()
    z[ev]+=raw[:,h+1]-raw[:,0]
    models[key]=z+shift(z,val,cost(anchor,val))
    rows.append([key,hits(models[key],val),hits(z,blind),cost(z,blind),hits(z,blind[low[blind]]),hits(z,te),cost(z,te)])
primary=max(names,key=lambda name:hits(models[name],val))
z=models[primary]
ci=[paired(dict(Original=anchor,Specialists=z),y,i,cost(s,i)) for i in [blind,te]]
print(primary,ci,rows)
publish(out,models,z-s,f"""<h1>Selective TIPS block 4 edits</h1>
<p>Head 7 kept the same top five images, swapping two dark contour patterns. The faceted spiral remained below threshold and the glowing polygon remained a false positive. No head reduced relief paint frequency in the top 50 or exceeded 190 blind hits at equal cost.</p><p>Scale one head’s output projection columns to 90% and recompute all later blocks. Keep the existing final-block edits, 12-group correction and hard-miss adjustments fixed. The unedited replay matches the preceding experiment.</p>
<p>{primary} maximizes selection hits at the Peak agree selection false-positive count, breaking ties by lowest head index. Paired 95% intervals for extra matched-cost hits versus Peak agree are {ci[0]} blind and {ci[1]} survey. The original head saw selection images. Reviews were reused. Scores are uncalibrated and equal FP and bias-only counts are retrospective. Hard hits started below 26.9%.</p>
<h2>Adjusted selection and fixed-offset evaluations</h2>"""+table(['Edit','Selection','Blind hits','FP','Hard','Survey hits','FP'],rows)+"""<h2>After selection adjustment</h2>""")

from keeper_opaudit import attach
attach(out,models,primary)
