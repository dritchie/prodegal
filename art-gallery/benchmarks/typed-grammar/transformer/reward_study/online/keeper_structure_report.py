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
out=out.parent/'keeper-structure'
a=np.load(out/'scores.npz')
np.testing.assert_array_equal(a['ev'],q['ev'])
assert np.isfinite(a['x']).all()
coarse,edges,sym=a['x'].T
limits=np.quantile(a['x'][v],.75,axis=0)
strong=(a['x']>limits).sum(1)>=2
for i in [blind,te]:
    dark=i[low[i]&(bright[i]<.25)]
    print(len(dark),sum(y[dark]),sum(strong[dark]),sum(strong[dark]&y[dark]))
for label,mask in [('Highlights',bright>=.25),('Structure',strong),('Union',strong|(bright>=.25)),('Edges',edges>limits[1]),('Symmetry',sym>limits[2]),('Coarse',coarse>limits[0])]:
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
z=models['Union 5']
publish(out,models,z-s,f"""<h1>Structure in dark images</h1>
<p>Structure identified three of 14 dark blind keepers among 36 candidates, but none crossed 50%. The missed examples have compact luminous forms against broad dark backgrounds. Rejects include a diffuse polygon and dim streaks.</p><p>Below 26.9% original probability, measure the ratio of 14-pixel to 224-pixel grayscale deviation, local gradient alignment in 49 cells at 56 pixels, and correlation with a half turn. Structure requires two measures above their low-score selection upper quartiles ({limits.round(3)}). Union also allows the previous highlight rule. Each gain amplifies positive group corrections to target the stated extra selection false positives.</p>
<p>Primary comparison Union 5 versus Highlights 5. Reused reviews motivated these tests. The selection set was seen by the original head. Scores are uncalibrated. Bias-only and equal FP counts are retrospective.</p><h2>Additional hits and false positives versus leader</h2>"""+table(['Rule','Gain','Selection','FP','Blind','FP','Survey','FP'],rows))
import json
from PIL import Image
sheet=Image.new('RGB',(480,320))
dark=blind[low[blind]&(bright[blind]<.25)&strong[blind]]
html='<h2>Dark images passing the structure rule</h2><p>Three missed keepers followed by three rejects closest to the new cutoff.</p><article>'
for n,k in enumerate(np.r_[dark[y[dark]],sorted(dark[~y[dark]],key=lambda k:abs(z[k]))[:3]]):
    j,num=divmod(int(k)-27088,1500)
    folder='live/blind-direct'+['1750-3620','6000'][j]+'-v2/'
    path=folder+json.loads((out.parent/folder/'manifest.json').read_text())[num]['file']+'.webp'
    sheet.paste(Image.open(out.parent/path).resize((160,160)),(160*(n%3),160*(n//3)))
    html+=f'<a href="{path}"><img src="{path}">{expit(z[k]):.1%}</a>'
sheet.save(out/'dark.jpg')
p=out.parent/(out.name+'.html')
p.write_text(p.read_text().replace('</html>',html+'</article></html>'))
