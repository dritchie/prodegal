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
out=out.parent/'keeper-depthrescue'
out.mkdir(exist_ok=True)
eligible=low&(anchor<0)
ref=val[eligible[val]]
features=enc['parts'].reshape(-1,5,2).sum(2)
center=features[ref].mean(0)
slope=(s[ref]-s[ref].mean())@(features[ref]-center)/np.sum((s[ref]-s[ref].mean())**2)
res=features-center-(s-s[ref].mean())[:,None]*slope
res/=res[ref].std(0)
signals=dict(zip(['Final','Block4','Block8','Block10','Block11'],res.T))
signals.update(Early=res[:,1:3].mean(1),Late=res[:,3:].mean(1),Constant=np.ones(len(s)))
diff=[]
for label,score in signals.items():
    diff.append([label,*[round(float(score[i[eligible[i]&y[i]]].mean()-score[i[eligible[i]&~y[i]]].mean()),3) for i in (val,blind,te)]])
    d=np.where(eligible,np.maximum(score,0),0)
    reject=val[~y[val]&(d[val]>0)]
    ratio=np.sort(-anchor[reject]/d[reject])
    for budget in [1,3,5]:
        z=anchor+ratio[budget-1:budget+1].mean()*d
        key=f'{label} {budget}'
        models[key]=z
        rows.append([key,*[x for i in (val,blind,te) for x in (hits(z,i)-hits(anchor,i),cost(z,i)-cost(anchor,i))]])
print(rows)
print(diff)
z=models['Block4 5']
publish(out,models,z-s,f"""<h1>Intermediate evidence in hard misses</h1>
<p>Block 4 had positive mean differences on all three splits. Its stronger boost recovered two radial compositions while admitting a nested hexagon and dense noisy textures. The primary early average gained no blind hits.</p><p>Sum the original TIPS and SigLIP logit contributions at each depth. Subtract their linear dependence on the original logit and standardize on eligible selection images. For original probabilities below 26.9% still below threshold under Peak agree, boost positive residuals only. Early averages blocks 4 and 8, Late averages 10 and 11. Constant uses the same boost for all eligible images.</p>
<h2>Mean residual difference between keepers and rejects</h2>"""+table(['Layer','Selection','Blind','Survey'],diff)+"""<p>Each gain targets the stated extra selection false positives. Early 3 is primary. Visual examples use Block4 5. The original head saw selection data. Reviews informed model choices. Scores are uncalibrated and equal FP and bias-only comparisons are retrospective.</p>
<h2>Additional hits and false positives versus Peak agree</h2>"""+table(['Rule','Selection','FP','Blind','FP','Survey','FP'],rows))
import json
from PIL import Image
sheet=Image.new('RGB',(480,320))
dark=blind[eligible[blind]&(z[blind]>=0)]
html='<h2>Hard cases promoted by Block4 5</h2><p>Up to three keepers first, then up to three rejects closest to the cutoff.</p><article>'
for n,k in enumerate(list(dark[y[dark]][:3])+sorted(dark[~y[dark]],key=lambda k:abs(z[k]))[:3]):
    j,num=divmod(int(k)-27088,1500)
    folder='live/blind-direct'+['1750-3620','6000'][j]+'-v2/'
    path=folder+json.loads((out.parent/folder/'manifest.json').read_text())[num]['file']+'.webp'
    sheet.paste(Image.open(out.parent/path).resize((160,160)),(160*(n%3),160*(n//3)))
    html+=f"<a href=\"{path}\"><img src=\"{path}\">{'Keeper' if y[k] else 'Reject'} {expit(z[k]):.1%}</a>"
sheet.save(out/'bright.jpg')
p=out.parent/(out.name+'.html')
p.write_text(p.read_text().replace('</html>',html+'</article></html>'))
