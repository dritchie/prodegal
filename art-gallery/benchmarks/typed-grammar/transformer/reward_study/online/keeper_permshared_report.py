from keeper_opbias_report import *
from keeper_opaudit import attach
out=out.parent/'keeper-pyramid'
out.mkdir(exist_ok=True)
v=enc['parts'][:,7]
res=v-v[val].mean()-(s-s[val].mean())*np.cov(v[val],s[val])[0,1]/np.var(s[val],ddof=1)
res=np.clip(res/res[val].std(),-2,2)
base=anchor.copy()
base[base>0]*=np.exp(-.25*res[base>0])
models={'Original':s,'Peak agree':anchor,'Block 10':base}
idx=np.flatnonzero(base[blind]>0)
bands=np.zeros((len(blind),4))
for j in range(0,len(idx),32):
    ids=idx[j:j+32]
    cache=out/f'band{j}.npz'
    a=np.load(cache)
    np.testing.assert_array_equal(ids,a['ids'])
    bands[ids]=a['values']
assert np.isfinite(bands).all()
out=out.parent/'keeper-permshared'
out.mkdir(exist_ok=True)
x=enc['parts'].astype(float).reshape(-1,5,2)[:,[1,2,3,4,0]]
x=(x-x[val].mean(0))/x[val].std(0)
g=x[:,:,0]-x[:,:,1]
def excess(d):
    return np.clip((d[blind]-d[val].mean())/d[val].std(),0,3)
p=.25*excess(abs(g.mean(1)))
w=.25*excess(abs(np.diff(g,axis=1)).max(1))
d=.5*bands[:,1]
combined=base.copy()
combined[blind]+=np.maximum(0,base[blind])*np.expm1(-p-d)
models['Combined']=combined
bank=np.load(out.parent/'keeper-penheads/scores.npz')
def edit(i,j):
    return bank['d'][:,np.flatnonzero((bank['settings']==[i,j]).all(1)).item()].astype(float)
eligible=(s < -1)&(anchor<0)
ref=val[eligible[val]&~y[val]]
rows=[]
signals={}
for label,arr,excluded in [('Penultimate',np.stack([edit(i,-1) for i in range(12)],1),7),('Final',prior['d'][:,1:],9),('TIPS',np.load(out.parent/'keeper-tipscut/scores.npz')['d'][:,1:],5)]:
    assert arr.shape==(len(s),12)
    x=np.delete(arr,excluded,axis=1)
    x=(x-x[ref].mean(0))/x[ref].std(0)
    signals[label]=x
def rescue(score):
    ratio=-anchor[ref]/np.maximum(score[ref],1e-9)
    scale=np.sort(ratio)[1:3].mean()
    z=combined.copy()
    z[eligible]=np.minimum(.04,anchor[eligible]+scale*np.maximum(score[eligible],0))
    assert cost(z,val)==cost(anchor,val)+2
    return z
x=signals['TIPS'][:,2]
models['TIPS 2']=rescue(x)
single=models['TIPS 2']
pair=rescue(.75*x+.25*signals['Final'][:,3])
models['Pair']=pair
assert result(pair,blind)[:4]==[192,31,8,188]
previous=np.where(std>=np.median(std[ref]),pair,single)
assert result(previous,blind)==[192,31,8,187,169,192,7]
models={'Original':s,'Peak agree':anchor,'Experiment 69':previous}
# Amplify the edit itself on selection examples without consulting their labels.
pool=val[np.abs(s[val])<1]
ev=np.r_[blind,te]
ev=ev[(np.abs(previous[ev])<.6)&(s[ev]>=-1)]
edit_delta=leader-s
for name,x in [('All',np.hstack(list(signals.values()))),*signals.items()]:
    a=x-x[pool].mean(0)
    a/=np.maximum(np.linalg.norm(a,axis=1,keepdims=True),1e-8)
    sim=a[ev]@a[pool].T
    for count in [8,32]:
        ids=np.argpartition(-sim,count-1,axis=1)[:,:count]
        expected=edit_delta[pool[ids]].mean(1)
        change=.25*np.maximum(0,edit_delta[ev]-np.maximum(0,expected))*(1-(previous[ev]/.6)**2)**2
        z=previous.copy()
        z[ev]+=change
        assert np.isfinite(z).all() and np.all(z>=previous)
        models[f'{name} {count}']=z
bank=np.stack(list(models.values())[3:])
assert bank.shape==(8,len(s))
votes=(bank>=0).sum(0)
models=dict(list(models.items())[:3])
candidates=(s>=0)&(previous<0)
neg=val[(s[val]>=0)&~y[val]]
rows=[]
from itertools import combinations
x=signals['TIPS']
delta=x-np.median(x[neg],axis=0)
def gate(r,q):return candidates&(r<=np.quantile(r[neg],q))
def restore(mask):
    z=previous.copy()
    z[mask]=np.minimum(.04,s[mask])
    assert np.array_equal(np.argsort(-z[blind])[:50],np.argsort(-previous[blind])[:50])
    return z
risk=delta.std(1)
target=blind[gate(risk,.1)[blind]&keep]
assert len(target)==1
def spreads(a):
    b=np.sort(a,axis=1)
    dev=abs(b-np.median(b,axis=1,keepdims=True))
    return {'SD':b.std(1),'Trimmed':b[:,1:-1].std(1),'Winsorized':np.clip(b,b[:,1:2],b[:,-2:-1]).std(1),'MAD':np.median(dev,axis=1),'Mean absolute':dev.mean(1),'Gini':2*(b@np.arange(1-b.shape[1],b.shape[1],2))/(b.shape[1]*(b.shape[1]-1))}
stats=spreads(delta)
sd=gate(stats['SD'],.1)
mad=gate(stats['MAD'],.1)
support=np.stack([gate(stats[key],.2) for key in ['Gini','Trimmed','Mean absolute','Winsorized']]).sum(0)
prev=restore(sd|(mad&(support<2)))
assert result(prev,blind)[0]==195
models['Experiment 75']=prev
refids=np.flatnonzero(base[blind]>0)
testids=np.flatnonzero((prev[blind]<0)&(votes[blind]>=5))
features=np.zeros((len(blind),4))
for i in np.union1d(refids,testids):
    with Image.open(out.parent/paths[i]) as im:
        im=im.convert('L')
        assert im.size==(900,900)
        a=np.asarray(im.resize((300,300),Image.Resampling.BOX),float)
    def tiles(x):return x.reshape(10,30,10,30).mean((1,3))
    gy,gx=np.gradient(a)
    direction=(gx+1j*gy)**2
    energy=tiles(abs(direction))
    global_align=abs(direction.mean())/max(energy.mean(),1e-9)
    local_align=abs(tiles(direction)).mean()/max(energy.mean(),1e-9)
    spread=np.sqrt(energy).mean()/max(np.sqrt(energy.mean()),1e-9)
    coarse=a.reshape(100,3,100,3).mean((1,3))
    small=np.sqrt(max(0,a.var()-coarse.var())/max(1e-9,np.asarray(im).var()))
    features[i]=small,global_align,local_align,spread
cuts=np.median(features[refids],0)
rows=[]
for i in testids:
    rows.append([i,votes[blind[i]],int(keep[i]),*features[i].round(4)])
print(cuts,rows)
for j,key in enumerate(['Texture only','Global','Local','Spread']):
    for n in [5,8]:
        z=prev.copy()
        ids=blind[testids[(votes[blind[testids]]>=n)&(features[testids,0]<=cuts[0])&(features[testids,j]<=cuts[j])]]
        z[ids]=np.minimum(.04,np.sort(bank[:,ids],axis=0)[-n])
        models[f'{key} {n}']=z
assert result(models['Texture only 8'],blind)[:4]==[196,32,5,188]
best=models['Global 8']
assert result(best,blind)==[196,32,5,187,169,196,7]
models={'Original':s,'Peak agree':anchor,'Experiment 82':best}
pos=best>=0
def auc(z,i):
    j=i[pos[i]]
    a=z[j[y[j]],None]-z[j[~y[j]]]
    return round(100*((a>0).mean()+.5*(a==0).mean()),2)
def scores(z):
    return [auc(z,i) for i in (blind,blind[:1500],blind[1500:],te)]
rows=[['Experiment 82',*scores(best)]]
pool=val[pos[val]]
spread=np.hstack(list(signals.values())).std(1)
spread=np.clip((spread-spread[pool].mean())/spread[pool].std(),-2,2)
rows=[['Experiment 82',*scores(best)]]
a=enc['parts'].astype(float)
scale=a[val].std(0)
a=(a-a[val].mean(0))/scale
keys=['mirrorY','dihedral']
proxies={}
diagnostics=[]
for k in keys+['symmetry','relief treatment']:
    directions=[]
    gaps=[]
    for i,j in [(slice(0,1500),slice(1500,None)),(slice(1500,None),slice(0,1500))]:
        src=blind[i]
        yes=np.flatnonzero(ops[k][i])
        no=np.flatnonzero(~ops[k][i])
        dist=abs(s[src[yes],None]-s[src[no]])
        match=no[dist.argmin(1)]
        valid=dist.min(1)<.05
        direction=(a[src[yes[valid]]]-a[src[match[valid]]]).mean(0)
        directions.append(direction/np.linalg.norm(direction))
        h=a@direction
        h=(h-h[val].mean())/h[val].std()
        proxies.setdefault(k,[]).append(h)
        m=ops[k][j]
        gaps.append(round(float(h[blind[j]][m].mean()-h[blind[j]][~m].mean()),3))
    diagnostics.append([k,round(float(directions[0]@directions[1]),3),*gaps])
    left,right=directions
    shared=np.where(left*right>0,np.sign(left)*np.minimum(abs(left),abs(right)),0)
    diagnostics[-1].append(int(np.count_nonzero(shared)))
    if left@right>0:
        h=a@shared
        proxies[k]=(h-h[val].mean())/h[val].std()
print(diagnostics)
variants={'Original order':s}
for label,ks in [('Symmetry',['symmetry']),('Relief',['relief treatment']),('Joint',['symmetry','relief treatment']),('Three',['symmetry','dihedral','relief treatment'])]:
    proxy=np.mean([proxies[k] for k in ks],0)
    for strength in [.125,.25]:
        variants[f'{label} {strength}']=s-strength*np.clip(proxy,-2,2)
for name,r in variants.items():
    cap=np.log(.7/.3)
    ref=pool[best[pool]<cap]
    signal=np.clip((r-np.median(r[ref]))/r[ref].std(),-3,3)
    def transform(b,h,w):
        z=b.copy()
        mid=(b>0)&(b<cap)
        x=b[mid]/cap
        z[mid]=cap*expit((1-w)*np.log(x/(1-x))+w*1.6*h[mid])
        return z
    for w in [.85]:
        z=transform(best,signal,w)
        np.testing.assert_array_equal(z[blind],np.concatenate([transform(best[j],signal[j],w) for j in np.array_split(blind,17)]))
        assert np.array_equal(z>=0,pos)
        key=f'{name} {w}'
        models[key]=z
        rows.append([key,*scores(z)])
print(rows)
primary='Symmetry 0.25 0.85'
html=header+"""<h1>Shared encoder contributions across archives</h1><p>Use the two score-matched unit directions from <a href="keeper-crossrank.html">experiment 97</a>. Keep coordinates of matching sign at the smaller absolute magnitude. Exclude Mirror Y because its directions oppose each other. Standardize projections on selection, average across indicated operations, clip to ±2 and subtract at the stated strength before the 0.85 blend between 50% and 70%. Joint combines symmetry and relief. Three adds dihedral. Primary uses symmetry at 0.25. The correction uses no archive identity at scoring time. Both archives informed the directions, without votes. Reused reviews, uncalibrated scores and retrospective costs. Survey omits texture reranking and final image rescue. Hard hits started below 26.9%.</p>"""+table(['Operation','Cosine','Early → late','Late → early','Matching signs'],diagnostics)+table(['Signal','Pooled %','Early %','Late %','Survey %'],rows)
specific=[[name,*[metrics(z,ops[k])[-1] for k in keys]] for name,z in models.items()]
print(specific)
html+=table(['Variant','Mirror Y gap pp','Dihedral gap pp'],specific)
from scipy.stats import rankdata
rng=np.random.default_rng(103)
bins=np.stack([np.argsort(s[blind[i:i+1500]])+i for i in (0,1500)]).reshape(-1,50)
j=blind[pos[blind]]
ix=np.r_[ref,j]
truth=y[j]
def simulate(perm):
    evidence=[]
    for op in ['symmetry','relief treatment','dihedral']:
        dirs=[]
        for start in [0,1500]:
            mask=ops[op][perm[start:start+1500]]
            src=blind[start:start+1500]
            yes=src[mask]
            no=src[~mask]
            no=no[np.argsort(s[no],kind='stable')]
            k=np.searchsorted(s[no],s[yes])
            left=no[np.maximum(k-1,0)]
            right=no[np.minimum(k,len(no)-1)]
            dl,dr=abs(s[yes]-s[left]),abs(s[yes]-s[right])
            match=np.where((dl<dr)|((dl==dr)&(left<right)),left,right)
            valid=np.minimum(dl,dr)<.05
            v=(a[yes[valid]]-a[match[valid]]).mean(0)
            dirs.append(v/np.linalg.norm(v))
        l,r=dirs
        h=np.where(l*r>0,np.sign(l)*np.minimum(abs(l),abs(r)),0)
        evidence.append(a[ix]@h/np.std(a[val]@h) if l@r>0 else np.zeros(len(ix)))
    u,v,w=evidence
    raw=s[ix]-np.repeat(np.clip([u,v,(u+v)/2,(u+v+w)/3],-2,2),2,axis=0)*np.tile([.125,.25],4)[:,None]
    f=raw[:,:len(ref)]
    h=np.clip((raw[:,len(ref):]-np.median(f,axis=1)[:,None])/f.std(1)[:,None],-3,3)
    z=np.stack([transform(best[j],t,.85) for t in h])
    n=truth.sum()
    return 100*(rankdata(z,axis=1)[:,truth].sum(1)-n*(n+1)/2)/(n*(len(j)-n))
obs=simulate(np.arange(len(blind)))
np.testing.assert_allclose(obs,[row[1] for row in rows[-8:]],atol=.0051)
null=[]
for _ in range(999):
    perm=np.arange(len(blind))
    perm[bins]=rng.permuted(bins,axis=1)
    null.append(simulate(perm))
null=np.array(null)
auditrows=[]
for name,x,t in [('Symmetry 0.25',obs[1],null[:,1]),('Best of eight',obs.max(),null.max(1))]:
    auditrows.append([name,round(x,3),round(t.mean(),3),round(np.quantile(t,.95),3),round((1+(t>=x).sum())/1000,3)])
print(auditrows)
html=html.replace('<h1>Shared encoder contributions across archives</h1>','<h1>Do shared directions beat shuffled tags?</h1><p>999 joint tag permutations within each archive in groups of 50 sorted by original score. Recompute matches and directions each time. Nonpositive direction cosine contributes zero. Compare the best of eight variants to each shuffled maximum. The upper tail includes the observation. This tests added ranking value conditional on earlier choices, assuming exchangeability within bins. It does not account for previous experiments. Images compare the symmetry variant with the original order control.</p>'+table(['Test','Observed %','Shuffle mean %','Shuffle 95th %','Upper tail'],auditrows))
sheet=Image.new('RGB',(800,320))
p0,p1=[expit(z[blind]) for z in (models['Original order 0.85'],models[primary])]
for row,label in enumerate(['Largest decreases','Largest increases']):
    html+=f'<h2>{label}</h2><article>'
    for col,i in enumerate(np.argsort((p1-p0)*(-1)**row)[:5]):
        path=paths[i]
        sheet.paste(Image.open(out.parent/path).resize((160,160)),(160*col,160*row))
        html+=f'<div><a href="{path}"><img src="{path}"></a>{p0[i]:.2%} → {p1[i]:.2%} · {"Keeper" if keep[i] else "Reject"}</div>'
    html+='</article>'
    print(label,keep[np.argsort((p1-p0)*(-1)**row)[:5]])
sheet.save(out/'review.jpg')
html+=table(['Model','Hits','Recovered','Lost','FP','Bias only','Equal FP','Hard'],[[k,*result(z,blind)] for k,z in models.items()])
for title,i in [('Early',np.arange(1500)),('Late',np.arange(1500,3000))]:
    rows=[]
    for name,z in models.items():
        top=i[np.argsort(-z[blind[i]])[:25]]
        row=[name,keep[top].sum()]
        for key in ['relief treatment','symmetry']:
            m=ops[key]
            k=i[keep[i]]
            p=expit(z[blind])
            row.extend([m[top].sum(),round(100*(p[k[m[k]]].mean()-p[k[~m[k]]].mean()),2)])
        rows.append(row)
    print(title,rows)
    html+=f'<h2>{title} archive</h2><p>Top counts are out of 25. Gaps are mean score differences in percentage points within human keepers.</p>'+table(['Model','Hits','Paint','Gap','Symmetry','Gap'],rows)
(out.parent/(out.name+'.html')).write_text(html+'</html>')
attach(out,models,primary)
