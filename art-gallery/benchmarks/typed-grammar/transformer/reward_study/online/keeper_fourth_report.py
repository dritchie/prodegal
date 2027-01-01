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
out=out.parent/'keeper-fourth'
out.mkdir(exist_ok=True)
data=np.load(out/'scores.npz')
ev=data['ev']
np.testing.assert_array_equal(ev,q['ev'])
raw=data['d']
assert np.isfinite(raw).all()
for j,ref in enumerate([t['d'][:,2],base-b]):
    err=np.abs(raw[:,j,0]-ref[ev])
    print(j,err.max(),np.percentile(err,99))
    assert err.max()<.1
for j,encname in enumerate(['TIPS','SigLIP']):
    for col,label in enumerate(['Attention 80','Attention 120','MLP 80','MLP 120'],1):
        d=np.zeros(len(s))
        d[ev]=raw[:,j,col]-raw[:,j,0]
        key=encname+' '+label
        z=anchor+d
        models[key]=z+shift(z,val,cost(anchor,val))
        rows.append([key,hits(z,blind),cost(z,blind),hits(z,blind[low[blind]]),hits(z,te),cost(z,te)])
z=models['TIPS Attention 80']
ci=[paired(dict(Original=anchor,Specialists=z),y,i,cost(s,i)) for i in [blind,te]]
print(ci,rows)
publish(out,models,z-s,f"""<h1>Direct block 4 edits</h1>
<p>All eight edits reduced equal-cost blind coverage. TIPS attention at 80% retained a luminous violet ribbon but missed a turquoise wash and a faceted spiral. False positives include sparse glowing outlines and repeating floral shapes.</p><p>Scale the attention output or MLP output projection, including bias, to 80% or 120% in one encoder. Recompute all downstream layers and feature taps with SigLIP heads 7/9 removed and TIPS head 5 halved. Add the paired difference to Peak agree while keeping its group and hard-miss corrections fixed.</p>
<p>Primary test TIPS Attention 80 versus Peak agree. Paired 95% intervals for extra matched-cost hits are {ci[0]} blind and {ci[1]} survey. The original head saw selection images and the reviews were reused. Scores are uncalibrated. Hard hits started below 26.9%. Equal FP and bias-only comparisons are retrospective.</p>
<h2>Fixed offset</h2>"""+table(['Edit','Blind hits','FP','Hard','Survey hits','FP'],rows)+"""<h2>Offsets matching Peak agree selection false positives</h2>""")
