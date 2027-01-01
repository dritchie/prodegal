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
out=out.parent/'keeper-permguard'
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
variants={'Experiment 98':s-.25*np.clip(proxies['symmetry'],-2,2)}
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
baseline=models[key]
affected=ops['mirrorY']|ops['dihedral']
all_sym=ops['symmetry']
mid=(best>0)&(best<cap)
cache=np.load('../../../portable/runtime/mirrors/aerlevsedi/scratch/keeper12088/keeper-featuretransfer/dataset.npz')
np.testing.assert_allclose(cache['s'],s[blind],atol=.0003)
feat=cache['x'].reshape(3000,5,2,768).astype(np.float32)
feat/=np.linalg.norm(feat,axis=-1,keepdims=True)
def apply(name,m):
    z=baseline.copy()
    j=blind[m&mid[blind]]
    z[j]=np.minimum(z[j],best[j])
    assert np.array_equal(z>=0,pos)
    models[name]=z
    rows.append([name,*scores(z)[:3],'—'])
apply('Graph 99',affected)
checks=[]
from scipy.stats import rankdata
def tagauc(m,v):
    n=m.sum()
    return round(100*(rankdata(v)[m].sum()-n*(n+1)/2)/(n*(len(m)-n)),2)
rng=np.random.default_rng(102)
perms=np.stack([np.r_[rng.permutation(affected[:1500]),rng.permutation(affected[1500:])] for _ in range(999)])
jpos=np.flatnonzero(pos[blind])
truth=keep[jpos]
b0=baseline[blind[jpos]]
b1=np.minimum(b0,best[blind[jpos]])
def pairacc(v):
    n=truth.sum()
    return 100*(rankdata(v,axis=-1)[:,truth].sum(1)-n*(n+1)/2)/(n*(len(truth)-n))
null=[]
observed=[]
for layer,depth in enumerate(['Final','4','8','10','11']):
    f=feat[:,layer]
    for label,x in [('TIPS',f[:,0]),('SigLIP',f[:,1]),('Both',f.reshape(3000,-1))]:
        sim=x[:1500]@x[1500:].T
        score=np.zeros(3000)
        neighbors=np.empty((3000,15),int)
        for i,j,t in [(slice(0,1500),slice(1500,None),sim),(slice(1500,None),slice(0,1500),sim.T)]:
            ids=np.argpartition(-t,14,axis=1)[:,:15]
            neighbors[i]=np.arange(3000)[j][ids]
            score[i]=affected[j][ids].mean(1)
        mask=score>=.3
        name=f'{label} {depth}'
        use=mask&mid[blind]&(baseline[blind]>best[blind])
        apply(name,mask)
        flags=perms[:,neighbors[jpos]].sum(2)>=5
        simacc=pairacc(np.where(flags,b1,b0))
        actual=pairacc(models[name][blind[jpos]][None,:])[0]
        assert round(actual,2)==rows[-1][1]
        null.append(simacc)
        observed.append(actual)
        checks.append([name,round(actual,3),round(simacc.mean(),3),round(np.quantile(simacc,.95),3),round((1+sum(simacc>=actual))/1000,3)])
maxima=np.max(null,axis=0)
checks.append(['Best of 15',round(max(observed),3),round(maxima.mean(),3),round(np.quantile(maxima,.95),3),round((1+sum(maxima>=max(observed)))/1000,3)])
print(checks)
primary='TIPS 10'
html=header+"""<h1>Does the symmetry gate outperform shuffled labels?</h1><p>Repeat experiment 101’s 15-neighbor caps with 999 shuffles of the combined Mirror Y or dihedral tag within each archive. Preserve tag counts, neighborhoods, human votes and experiment 98 scores. Each shuffle is shared across all 15 variants. Compare the best observed pair accuracy with the maximum for each shuffle to account for choosing the winning layer. Tail fraction includes the observed result. This tests only the additional gate, assumes exchangeability within archives and cannot correct for earlier reuse of reviews. Images show TIPS 10 versus experiment 98. No survey features for this gate. Uncalibrated scores, retrospective costs. Hard hits started below 26.9%.</p>"""+table(['Gate','Observed %','Shuffle mean %','Shuffle 95th %','Upper tail'],checks)+table(['Variant','Pooled %','Early %','Late %','Survey %'],rows)
specific=[[name,*[metrics(z,ops[k])[-1] for k in keys]] for name,z in models.items()]
print(specific)
html+=table(['Variant','Mirror Y gap pp','Dihedral gap pp'],specific)
sheet=Image.new('RGB',(800,320))
p0,p1=[expit(z[blind]) for z in (baseline,models[primary])]
for row,label in enumerate(['Largest decreases','Next five decreases']):
    html+=f'<h2>{label}</h2><article>'
    for col,i in enumerate(np.argsort(p1-p0)[:np.sum(p1<p0)][row*5:row*5+5]):
        path=paths[i]
        sheet.paste(Image.open(out.parent/path).resize((160,160)),(160*col,160*row))
        html+=f'<div><a href="{path}"><img src="{path}"></a>{p0[i]:.2%} → {p1[i]:.2%} · {"Keeper" if keep[i] else "Reject"}</div>'
    html+='</article>'
    print(label,keep[np.argsort(p1-p0)[:np.sum(p1<p0)][row*5:row*5+5]])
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
