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
from keeper_opbias import audit
from keeper_correction import header,result
from PIL import Image
out=out.parent/'keeper-opbias'
out.mkdir(exist_ok=True)
ops,paths=audit(out.parent)
keep=y[blind]
def metrics(z,m):
    v=z[blind]
    top=np.argsort(-v)
    k=top[keep[top]]
    p=expit(v)
    return [round(100*m[top[:50]].mean()),round(100*m[k[:50]].mean()),round(100*(p[keep&m].mean()-p[keep&~m].mean()),1)]
def summary(z):
    return [[k,round(100*m.mean(),1),round(100*m[keep].mean(),1),int(sum(m&keep)),*metrics(z,m)] for k,m in ops.items()]
def compress(z,paint=.80,sym=.94):
    r=z.astype(float).copy()
    r[blind]-=np.maximum(r[blind],0)*(1-paint**ops['relief treatment'].astype(int)*sym**ops['symmetry'].astype(int))
    assert np.array_equal(r>=0,z>=0)
    return r
if __name__=='__main__':
    corrected=compress(anchor)
    scores={'Original':s,'Peak agree':anchor,'Mild':corrected,'Strong':compress(anchor,.70,.85)}
    html=header+"""<h1>Relief and symmetry in the highest scores</h1><p>Relief paint was overrepresented in the top 50. Hybrid relief was underrepresented. Older graphs encode relief paint as a relief operation with a palette. Including those nodes corrects an earlier undercount. Mild pushed paint below keeper prevalence while Strong pushed both paint and symmetry below their prevalence among keepers. The highest scores still include dark contours and repetitive textures. Reducing node frequency alone does not guarantee visual variety.</p><p>3,000 archived blind draws, including 350 human keepers. Top 50 ranks all draws. Top K ranks the 50 highest-scoring human keepers. Gap is the difference in mean sigmoid scores in percentage points among keepers with versus without the operation. These scores are uncalibrated. Groups overlap and some are small. Graph presence does not establish visible influence or causation.</p>
<p>Relief treatment means paint lighting, method means hybrid relief and op means a relief operation. Symmetry includes mirror, rotate, dihedral, glide, tile, brick, wallpaper and hyperbolic modes on symmetry and transform nodes. Other mappings are listed separately.</p>
<p>Mild multiplies positive logits by 0.80 for relief paint and 0.94 for symmetry. Strong multiplies positive logits by 0.70 for relief paint and 0.85 for symmetry, once each. This graph-dependent diagnostic uses patterns observed on these reviews. It preserves every 50% decision. It has not been validated on fresh data or applied to production.</p>"""
    html+=table(['Model','Hits','Recovered','Lost','FP','Bias only','Equal FP','Hard'],[[k,*result(v,blind)] for k,v in scores.items()])
    sheet=Image.new('RGB',(800,640))
    for j,(name,z) in enumerate(scores.items()):
        rows=summary(z)
        print(name,result(z,blind),[r for r in rows if r[0] in ('symmetry','relief treatment','dihedral','wallpaper','mirrorY')])
        html+=f'<h2>{name}</h2><p>{keep[np.argsort(-z[blind])[:50]].sum()} of the top 50 were human keepers.</p>'+table(['Node','Draw %','Keeper %','Keeper n','Top 50 %','Top K %','Gap pp'],rows)+'<article>'
        for col,i in enumerate(np.argsort(-z[blind])[:10]):
            path=paths[i]
            if col<5:sheet.paste(Image.open(out.parent/path).resize((160,160)),(160*col,160*j))
            desc=', '.join(k for k,m in ops.items() if m[i] and k not in ('relief','symmetry'))
            html+=f'<div><a href="{path}"><img src="{path}"></a>{expit(z[blind[i]]):.2%} · {"Keeper" if keep[i] else "Reject"}<br><small>{desc}</small></div>'
        html+='</article>'
    sheet.save(out/'review.jpg')
    (out.parent/'keeper-opbias.html').write_text(html+'</html>')
