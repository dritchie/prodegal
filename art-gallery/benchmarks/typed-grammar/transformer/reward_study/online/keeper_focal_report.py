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
for label,score in [('Focal',peak*share),('Peak',peak),('Share',share),('Energy',rms),('Constant',np.ones_like(s))]:
    d=np.where(dark,np.maximum(score,0),0)
    reject=val[~y[val]&(d[val]>0)]
    ratio=np.sort(-anchor[reject]/d[reject])
    for budget in [1,3,5]:
        z=anchor+ratio[budget-1:budget+1].mean()*d
        key=f'{label} {budget}'
        models[key]=z
        rows.append([key,*[x for i in (val,blind,te) for x in (hits(z,i)-hits(anchor,i),cost(z,i)-cost(anchor,i))]])
print(rows)
z=models['Focal 3']
publish(out,models,z-s,f"""<h1>Isolated highlights in dark images</h1>
<p>Focal 3 recovered three more dark blind keepers including a violet ribbon and layered arcs. It also admitted a sparse glowing polygon and diffuse flecks. Peak 1 reached 189 hits at the original 187 false positives.</p><p>Start from Highlights. For original scores below 26.9% and grayscale 95th percentile below 0.25, measure positive deviations from median gray on a 56 × 56 grid. Peak is the eighth highest deviation. Share is the fraction of squared positive deviations in the strongest 14 × 14 window. Energy is the root mean square there. Focal multiplies Peak and Share. Constant gives all eligible images the same logit boost.</p>
<p>Gains target one, three or five additional selection false positives. Primary test Focal 3. Reviewed failures motivated this test. The original head saw selection images. Scores are uncalibrated and equal FP and bias-only comparisons are retrospective.</p><h2>Additional hits and false positives versus Highlights</h2>"""+table(['Rule','Selection','FP','Blind','FP','Survey','FP'],rows))
import json
from PIL import Image
sheet=Image.new('RGB',(480,320))
dark=blind[dark[blind]&(z[blind]>=0)]
html='<h2>Dark images promoted by Focal 3</h2><p>Keepers first, then up to three rejects closest to the cutoff.</p><article>'
for n,k in enumerate(np.r_[dark[y[dark]][:3],sorted(dark[~y[dark]],key=lambda k:abs(z[k]))[:3]]):
    j,num=divmod(int(k)-27088,1500)
    folder='live/blind-direct'+['1750-3620','6000'][j]+'-v2/'
    path=folder+json.loads((out.parent/folder/'manifest.json').read_text())[num]['file']+'.webp'
    sheet.paste(Image.open(out.parent/path).resize((160,160)),(160*(n%3),160*(n//3)))
    html+=f'<a href="{path}"><img src="{path}">{expit(z[k]):.1%}</a>'
sheet.save(out/'dark.jpg')
p=out.parent/(out.name+'.html')
p.write_text(p.read_text().replace('</html>',html+'</article></html>'))
