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
out=out.parent/'keeper-selectreplay'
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
from keeper_survey import labs
files=[f'{folder}/{k}.webp' for folder,l in zip(['grammar-live','active-live','active2-live','active3-live'],labs) for k in l['ids']]

def native(i):
    with Image.open(out.parent/files[i]) as im:
        assert im.size==(900,900)
        np.testing.assert_allclose(np.asarray(im.convert('RGB').resize((224,224),Image.Resampling.BILINEAR).convert('L')).mean()/255,light['x'][i,0],atol=.0001)
        return im.convert('L')
replay=np.r_[te,val]
for ii in replay[base[replay]>0]:
    im=native(ii)
    v0,v1,v2=[np.asarray(im.resize((side,side),Image.Resampling.BOX)).var() for side in [900,300,100]]
    band=np.sqrt(max(0,v1-v2)/max(v0,1e-8))
    combined[ii]=base[ii]*np.exp(-.25*np.clip((abs(g.mean(1))[ii]-abs(g.mean(1))[val].mean())/abs(g.mean(1))[val].std(),0,3)-.5*band)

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
scales=np.zeros((len(blind),3,3,2))
def measure(i):
    with Image.open(out.parent/paths[i]) as im:
        im=im.convert('L')
        assert im.size==(900,900)
        a=np.asarray(im.resize((300,300),Image.Resampling.BOX),float)
    var=max(np.asarray(im).var(),1e-9)
    for r0,n0 in enumerate([150,300,450]):
        arr=np.asarray(im.resize((n0,n0),Image.Resampling.BOX),float)
        low=arr.reshape(n0//3,3,n0//3,3).mean((1,3))
        detail0=np.sqrt(max(0,arr.var()-low.var())/var)
        energy0=sum(v*v for v in np.gradient(arr))
        for t0,k0 in enumerate([5,10,15]):
            tile0=energy0.reshape(k0,n0//k0,k0,n0//k0).mean((1,3))
            scales[i,r0,t0]=detail0,np.sqrt(tile0).mean()/max(np.sqrt(tile0.mean()),1e-9)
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
for i in np.union1d(refids,testids):measure(i)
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
sf=np.zeros((len(s),4))
ss=np.zeros((len(s),3,3,2))
def survey_measure(i):
    im=native(i)
    a=np.asarray(im.resize((300,300),Image.Resampling.BOX),float)
    var=max(np.asarray(im).var(),1e-9)
    for r0,n0 in enumerate([150,300,450]):
        arr=np.asarray(im.resize((n0,n0),Image.Resampling.BOX),float)
        low=arr.reshape(n0//3,3,n0//3,3).mean((1,3))
        detail0=np.sqrt(max(0,arr.var()-low.var())/var)
        energy0=sum(v*v for v in np.gradient(arr))
        for t0,k0 in enumerate([5,10,15]):
            tile0=energy0.reshape(k0,n0//k0,k0,n0//k0).mean((1,3))
            ss[i,r0,t0]=detail0,np.sqrt(tile0).mean()/max(np.sqrt(tile0.mean()),1e-9)
    def tiles(x):return x.reshape(10,30,10,30).mean((1,3))
    gy,gx=np.gradient(a)
    direction=(gx+1j*gy)**2
    energy=tiles(abs(direction))
    global_align=abs(direction.mean())/max(energy.mean(),1e-9)
    local_align=abs(tiles(direction)).mean()/max(energy.mean(),1e-9)
    spread=np.sqrt(energy).mean()/max(np.sqrt(energy.mean()),1e-9)
    coarse=a.reshape(100,3,100,3).mean((1,3))
    small=np.sqrt(max(0,a.var()-coarse.var())/max(1e-9,np.asarray(im).var()))
    sf[i]=small,global_align,local_align,spread

for ii in replay[(prev[replay]<0)&(votes[replay]>=8)]:
    survey_measure(ii)
    if np.all(sf[ii,:2]<=cuts[:2]):best[ii]=min(.04,np.sort(bank[:,ii])[-8])
print('Stage82',result(best,te))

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
start=models['Symmetry 0.25 0.85']
models={'Original':s,'Peak agree':anchor,'Experiment 82':best,'Experiment 98':start}
near=(start<0)&(start>=-1)
neg=val[near[val]&~y[val]]
rows=[]
for name,x in [('All',np.hstack(list(signals.values()))),*signals.items()]:
    r=x.std(1)
    # Remove the linear trend in spread with score among negatives.
    slope=np.cov(start[neg],r[neg])[0,1]/np.var(start[neg],ddof=1)
    h=r-slope*start
    for budget in [1,3,5]:
        cut=np.sort(h[neg])[::-1][budget-1:budget+1].mean()
        z=start.copy()
        mask=near&(h>=cut)
        z[mask]=np.minimum(.04,(h[mask]-cut)/h[neg].std()*.04)
        assert cost(z,val)==cost(start,val)+budget and np.all(z>=start)
        key=f'{name} {budget}'
        models[key]=z
        rows.append([key,hits(z,val)-hits(start,val),budget,round(cut,4)])
candidate=models['Penultimate 3']
models={'Original':s,'Peak agree':anchor,'Experiment 98':start,'Experiment 106':candidate}
parts=enc['parts'].reshape(len(s),5,2).sum(1)
def residual(r):
    h=r-start*np.cov(start[neg],r[neg])[0,1]/np.var(start[neg],ddof=1)
    return (h-h[neg].mean())/h[neg].std()
tips,sl=[residual(r) for r in parts.T]
rows=[]
for name,h in [('TIPS',tips),('SigLIP',sl),('Minimum',np.minimum(tips,sl)),('Agreement',-abs(tips-sl)),('Final spread',residual(signals['Final'].std(1))),('TIPS spread',residual(signals['TIPS'].std(1)))]:
    for q0 in [.5,.75]:
        cut=np.quantile(h[neg],q0)
        z=np.where(h>=cut,candidate,start)
        assert np.all(z>=start) and np.all(z<=candidate)
        key=f'{name} {q0}'
        models[key]=z
        rows.append([key,hits(z,val)-hits(start,val),cost(z,val)-cost(start,val)])
gate=models['SigLIP 0.75']
models={'Original':s,'Peak agree':anchor,'Experiment 98':start,'Experiment 106':candidate,'Experiment 107':gate}
ids=np.flatnonzero((candidate[blind]>=0)&(start[blind]<0))
for i in ids:measure(i)
rows=[['Median','—','—',*cuts.round(3)]]
for i in ids:
    rows.append([int(i),int(keep[i]),int(gate[blind[i]]>=0),*features[i].round(3)])
print([r for r in rows if r[2]!=0])
for name,b0 in [('Wide',candidate),('Gated',gate)]:
    for label,cols in [('Spread',[3]),('Detail',[0]),('Local',[2]),('Concentrated',[0,3]),('Orientation',[0,1])]:
        z=start.copy()
        j=blind[ids[np.all(features[ids][:,cols]<=cuts[cols],axis=1)]]
        z[j]=b0[j]
        models[name+' '+label]=z
original=models['Gated Concentrated']
models={'Original':s,'Peak agree':anchor,'Experiment 98':start,'Experiment 108':original}
ids=np.flatnonzero((gate[blind]>=0)&(start[blind]<0))
rows=[]
passes=[]
for r,n in enumerate([150,300,450]):
    for t,k in enumerate([5,10,15]):
        f=scales[:,r,t]
        runs=[]
        for q0 in [.4,.45,.5,.55,.6]:
            mask=(f[ids]<=np.quantile(f[refids],q0,axis=0)).all(1)
            passes.append(mask)
            z=start.copy()
            j=blind[ids[mask]]
            z[j]=gate[j]
            if q0==.5:
                models[f'{n} px grid {k}']=z
            runs.append([int(keep[ids[mask]].sum()),int((~keep[ids[mask]]).sum())])
        rows.append([n,k,*[f'{a}/{b}' for a,b in runs],runs.count([2,0])])
passes=np.array(passes)
print(rows,passes.sum(0),ids,keep[ids])
primary='Majority'
z=start.copy()
j=blind[ids[passes.mean(0)>.5]]
z[j]=gate[j]
models[primary]=z
leader109=z.copy()

for ii in replay[(gate[replay]>=0)&(start[replay]<0)]:
    survey_measure(ii)
    if sum(np.all(ss[ii,ri,ti]<=np.quantile(scales[refids,ri,ti],qq,axis=0)) for ri in range(3) for ti in range(3) for qq in [.4,.45,.5,.55,.6])>=23:leader109[ii]=gate[ii]
print('Stage109',result(leader109,te))
models={'Original':s,'Peak agree':anchor,'Experiment 98':start,'Experiment 109':leader109}
raw=enc['parts'].astype(float)
design=np.c_[np.ones(len(s)),s]
r=raw-design@np.linalg.lstsq(design[val],raw[val],rcond=None)[0]
r=np.maximum(r/r[val].std(0)-.5,0)
effects={}
info=[]
for key in ['relief treatment','symmetry']:
    hs=[]
    for j in range(2):
        idx=np.arange(1500*j,1500*(j+1))
        m=ops[key][idx]
        t=r[blind[idx]]
        delta=t[m].mean(0)-t[~m].mean(0)
        taps=np.argsort(-delta)[:2]
        info.append([key,j+1,*taps,*np.round(delta[taps],3)])
        hs.append(r[:,taps].mean(1))
    h=np.mean(hs,0)
    for j in range(2):
        i=blind[1500*j:1500*(j+1)]
        h[i]=hs[1-j][i]
    effects[key]=h
print('Taps',info)
h=np.mean(list(effects.values()),0)
tail=leader109-np.maximum(leader109-np.log(4),0)*(1-np.exp(-h))
models['Experiment 117']=tail
pair=raw.reshape(len(s),5,2).sum(1)
pair=(pair-pair[val].mean(0))/pair[val].std(0)
support=pair.min(1)
ref=val[leader109[val]>0]
broad=leader109-np.minimum(.8*np.maximum(leader109-.1,0),.7*effects['symmetry'])
models['Experiment 118']=np.where(leader109>=np.quantile(leader109[ref],.75),tail,broad)
primary='Experiment 118'
from scipy.stats import rankdata
chunks=[]
for j in range(0,len(paths),100):
    f=out.parent/'keeper-lowcontrast'/f'contrast{j}.npz'
    batch=paths[j:j+100]
    if not f.exists():
        values=[]
        for path in batch:
            with Image.open(out.parent/path) as im:
                assert im.size==(900,900)
                values.append(np.asarray(im.convert('L')).std())
        tmp=f.with_suffix('.tmp.npz')
        np.savez(tmp,values=values,ids=np.array(batch,dtype=str))
        tmp.replace(f)
    with np.load(f) as data:
        np.testing.assert_array_equal(data['ids'],np.array(batch,dtype=str))
        chunks.extend(data['values'])
contrast=np.array(chunks)
source=models['Experiment 118']
low=contrast<=np.quantile(contrast,.25)
delta=pair[blind,1]-pair[blind,0]
delta=np.clip((delta-delta[low].mean())/delta[low].std(),-1,1)
for name,weight in [('Offset',1),('SigLIP',1+delta),('TIPS',1-delta)]:
    for amount in [.1,.2,.4]:
        z=source.copy()
        ii=blind[low&(source[blind]<0)]
        margin=source[ii]+amount*np.broadcast_to(weight,low.shape)[low&(source[blind]<0)]
        z[ii]=np.where(margin>0,.04*margin/(.04+np.maximum(margin,0)),margin)
        assert cost(z+shift(z,blind,187),blind)==187
        models[f'{name} {amount}']=z
models={k:models[k] for k in ['Original','Peak agree','Experiment 118','SigLIP 0.2','SigLIP 0.4']}
ids=np.flatnonzero((models['SigLIP 0.4'][blind]>=0)&(source[blind]<0))
for i in ids:measure(i)
print('Spatial medians',np.median(features[ids[keep[ids]]],0),np.median(features[ids[~keep[ids]]],0))
detail,align,local,spread=features[ids].T
means=[]
for i in ids:
    with Image.open(out.parent/paths[i]) as im:
        means.append(np.asarray(im.convert('L')).mean())
mu=np.array(means)
relative=contrast[ids]/np.maximum(mu,1)
dark=mu<np.median(mu)
flat=relative<np.median(relative)
fine=detail>np.median(detail)
def filtered(mask):
    z=source.copy()
    ii=blind[ids[dark&fine&mask]]
    z[ii]=models['SigLIP 0.2'][ii]
    assert cost(z+shift(z,blind,187),blind)==187
    return z
models['Experiment 127']=filtered(True)
rows=[]
a=signals['Final'][blind[ids]]
from itertools import combinations
models['Experiment 129']=filtered(a.std(1)>np.median(a.std(1)))
rates=[]
cases=dark&fine&(models['SigLIP 0.2'][blind[ids]]>=0)
for size in [6,7,8,9,10]:
    subsets=np.array(list(combinations(range(11),size)))
    h=a[:,subsets].std(2)
    rate=(h>np.quantile(h,.4,axis=0)).mean(1)
    rates.append(rate)
    for j in np.flatnonzero(cases):
        if size==6:rows.append([ids[j],int(keep[ids[j]])])
    for row,v0 in zip(rows,rate[cases]):row.append(round(v0,3))
avg=np.mean(rates,0)
baseline=filtered(avg>=.25)

diff=pair[:,1]-pair[:,0]
diff=np.clip((diff-diff[blind[low]].mean())/diff[blind[low]].std(),-1,1)
margin=source+.2*(1+diff)
for ii in replay[(source[replay]<0)&(margin[replay]>=0)]:
    gray=np.asarray(native(ii))
    if gray.std()>np.quantile(contrast,.25) or gray.mean()>=np.median(mu):continue
    survey_measure(ii)
    if sf[ii,0]<=np.median(detail):continue
    support0=[]
    for size in range(6,11):
        sub=np.array(list(combinations(range(11),size)))
        cutoff0=np.quantile(a[:,sub].std(2),.4,axis=0)
        support0.append((signals['Final'][ii][sub].std(1)>cutoff0).mean())
    if np.mean(support0)>=.25:baseline[ii]=.04*margin[ii]/(.04+margin[ii])
print('Stage131',result(baseline,te))
models['Experiment 131']=baseline
models={k:models[k] for k in ['Original','Peak agree','Experiment 118','Experiment 131']}
rows=[]
locked=(s>=0)!=(baseline>=0)
window=np.maximum(0,1-abs(s))
active=(window>0)&~locked
pool=val[active[val]&~y[val]]
mid=raw[:,2:].reshape(len(s),4,2)
u=(mid-mid[pool].mean(0))/mid[pool].std(0)
early=u[:,:2].mean(1)
late=u[:,2:].mean(1)
d=late-early
for name,h in [('Product',d.prod(1)),('Minimum',d.min(1)),('Divergence',abs(d[:,0]-d[:,1])),('Persistence',(early*late).mean(1)),('Alignment',u.prod(2).mean(1)),('Curvature',abs(np.diff(u,n=2,axis=1)).mean((1,2)))]:
    h=np.clip((h-h[pool].mean())/h[pool].std(),-2,2)
    for w in [-.05,-.075,-.1,-.125,-.15,-.2,-.3,-.4]:
        score=s+w*h*window
        offsets=np.sort(-score[pool]/window[pool])
        k=cost(s,pool)
        offset=offsets[k-1:k+1].mean()
        edited=score+offset*window
        crossed=active&((edited>=0)!=(s>=0))
        z=np.where(crossed,edited,baseline)
        assert cost(z,val)==cost(baseline,val)
        title=f'{name} {w}'
        models[title]=z
        rows.append([title,cost(z,val),*[int(sum(crossed[blind]&m)) for m in [keep&(s[blind]<0),keep&(s[blind]>=0),~keep&(s[blind]<0),~keep&(s[blind]>=0)]]])
neighbors=np.load(out.parent/'keeper-embedding/scores.npz')
ev=neighbors['ev']
from keeper_survey import tr
rates=[]
for key in ['local_nn','bce_nn','class_nn','frozen']:
    nn=neighbors[key]
    assert np.isin(nn,np.setdiff1d(tr,val)).all()
    rates.append(y[nn].sum(1))
bank=models
models={k:bank[k] for k in ['Original','Peak agree','Experiment 131']}
for key,votes,limit in [('Frozen',rates[-1],0),('Maximum',np.max(rates,axis=0),2)]:
    mask=np.zeros(len(s),bool)
    mask[ev]=votes<=limit
    for w in [.05,.075,.1,.125,.15,.2,.3,.4]:
        candidate=bank[f'Curvature {-w}']
        drop=(baseline>=0)&(candidate<0)
        models[f'{key} {w}']=np.where(drop&mask,candidate,baseline)
leader=models['Frozen 0.2']
models={k:models[k] for k in ['Original','Peak agree','Experiment 131']}
models['Experiment 139']=leader
rows=[]
lum=light['x'][:,0]
for title,idx in [('Review',blind),('Survey',te)]:
    for lo,hi in [(0,.25),(.25,.5),(.5,.75),(.75,1.01)]:
        j=idx[(lum[idx]>=lo)&(lum[idx]<hi)]
        k=j[y[j]]
        rows.append([title,lo,len(j),len(k),hits(leader,j),round(100*hits(leader,j)/max(1,len(k)),1),cost(leader,j),int(sum(leader[k]<-1))])
print('Light',rows)
for strength in [.1,.2,.3]:
    votes=np.stack([bank[f'{key} {-strength}']>=0 for key in ['Product','Minimum','Divergence','Persistence','Alignment','Curvature']]).sum(0)
    for n in [1,2]:
        for cutoff in [.5,.75]:
            z=leader.copy()
            mask=(baseline<0)&(leader<0)&(votes>=n)&(lum>=cutoff)
            z[mask]=.002*votes[mask]+.001*expit(leader[mask])
            models[f'{strength} x{n} L{cutoff}']=z
leader=models['0.2 x2 L0.75']
models={k:models[k] for k in ['Original','Peak agree','Experiment 139']}
models['Experiment 141']=leader
hard=(lum>=.5)&(lum<.75)&(leader< -1)&(baseline<0)
neg=val[hard[val]&~y[val]]
rows=[]
from scipy.stats import rankdata
for label,h in [('Original',leader),('TIPS',pair[:,0]),('SigLIP',pair[:,1]),('Final',signals['Final'].std(1)),('Penultimate',signals['Penultimate'].std(1)),('Neighbors',np.zeros_like(s))]:
    if label=='Neighbors':h[ev]=np.mean(rates,axis=0)
    h=(h-h[neg].mean())/h[neg].std()
    score=h+.25*leader
    for title,ix in [('Review',blind),('Survey',te)]:
        j=ix[hard[ix]]
        n=y[j].sum()
        rows.append([label,title,len(j),int(n),round((rankdata(score[j])[y[j]].sum()-n*(n+1)/2)/(n*(len(j)-n)),3)])
    for b in [1,2]:
        cut=np.sort(score[neg])[::-1][b-1:b+1].mean()
        z=leader.copy()
        m=hard&(score>cut)
        z[m]=.04*np.tanh(score[m]-cut)
        models[f'{label} {b}']=z
print('Bright',rows)
rescuebank=models
leader=models['SigLIP 1']
models={k:models[k] for k in ['Original','Peak agree','Experiment 141']}
models['Experiment 142']=leader
idx=np.flatnonzero(hard[blind]&(leader[blind]<0))
spatial=[]
for i in idx:
    with Image.open(out.parent/paths[i]) as im:
        a=np.asarray(im.convert('L').resize((224,224),Image.Resampling.BOX),float)
    bg=np.median(a)
    mass=(a-bg)**2
    tiles=mass.reshape(14,16,14,16).mean((1,3))
    spatial.append([(abs(a-bg)<10).mean(),1-np.sqrt(tiles).mean()/max(1e-8,np.sqrt(tiles.mean())),tiles[3:11,3:11].sum()/max(1e-8,tiles.sum())])
np.savez(out/'space.npz',ids=idx,features=spatial)
rows=[]
for label,h in zip(['Uniform','Concentrated','Central'],np.array(spatial).T):
    m=keep[idx]
    rows.append([label,*np.round([np.median(h[m]),np.median(h[~m]),(rankdata(h)[m].sum()-m.sum()*(m.sum()+1)/2)/(m.sum()*(~m).sum())],3)])
    for q in [.5,.75]:
        for signal in ['Penultimate 1','TIPS 2']:
            z=leader.copy()
            ii=blind[idx[h>=np.quantile(h,q)]]
            z[ii]=np.maximum(z[ii],rescuebank[signal][ii])
            models[f"{label} {q} {signal}"]=z
leader=models['Concentrated 0.5 TIPS 2']
models={k:models[k] for k in ['Original','Peak agree','Experiment 142']}
models['Experiment 143']=leader
uniform,concentration,central=np.array(spatial).T
grid=[(r,g) for r in [112,224,448] for g in [7,14,28]]
metrics=[]
for i in idx:
    with Image.open(out.parent/paths[i]) as im:
        gray=im.convert('L')
    vals=[]
    for r,g in grid:
        a=np.asarray(gray.resize((r,r),Image.Resampling.BOX),float)
        tiles=((a-np.median(a))**2).reshape(g,r//g,g,r//g).mean((1,3))
        vals.append(1-np.sqrt(tiles).mean()/max(1e-8,np.sqrt(tiles.mean())))
    metrics.append(vals)
metrics=np.array(metrics)
np.testing.assert_allclose(metrics[:,4],concentration)
def apply_spread(mask):
    z=leader.copy()
    ii=blind[idx[mask&(leader[blind[idx]]<0)]]
    z[ii]=np.maximum(z[ii],rescuebank['Penultimate 1'][ii])
    return z
rows=[]
for q in [.15,.2,.25,.3,.35,.4,.5]:
    passes=metrics<np.quantile(metrics,q,axis=0)
    for (r,g),mask in zip(grid,passes.T):
        rows.append([q,r,g,*result(apply_spread(mask),blind)])
    models[f'Vote {q}']=apply_spread(passes.sum(1)>=5)
    print('Scale',q,[(a[3],a[6]) for a in rows[-9:]])
from keeper_survey import labs
files=[f'{folder}/{k}.webp' for folder,l in zip(['grammar-live','active-live','active2-live','active3-live'],labs) for k in l['ids']]
j=replay[hard[replay]&(leader[replay]<0)&((rescuebank['TIPS 2'][replay]>=0)|(rescuebank['Penultimate 1'][replay]>=0))]
x=[]
for i in j:
    with Image.open(out.parent/files[i]) as im:
        assert im.size==(900,900)
        np.testing.assert_allclose(np.asarray(im.convert('RGB').resize((224,224),Image.Resampling.BILINEAR).convert('L')).mean()/255,lum[i],atol=.0001)
        gray=im.convert('L')
    vals=[]
    for r,g in grid:
        a=np.asarray(gray.resize((r,r),Image.Resampling.BOX),float)
        tiles=((a-np.median(a))**2).reshape(g,r//g,g,r//g).mean((1,3))
        vals.append(1-np.sqrt(tiles).mean()/max(1e-8,np.sqrt(tiles.mean())))
    x.append(vals)
x=np.array(x).reshape(-1,9)
primary='Vote 0.25'
before=leader[j].copy()
models['Experiment 143']=leader.copy()
for name,z in models.items():
    if not (name.startswith('Vote') or name=='Experiment 143'):continue
    ii=j[x[:,4]>=np.median(concentration)]
    z[ii]=np.maximum(z[ii],rescuebank['TIPS 2'][ii])
    if name.startswith('Vote'):
        ii=j[((x<np.quantile(metrics,float(name.split()[1]),axis=0)).sum(1)>=5)&(z[j]<0)]
        z[ii]=np.maximum(z[ii],rescuebank['Penultimate 1'][ii])
print('Survey cases',len(j),sum(y[j]),sum(models[primary][j]>=0))
import keeper_opbias_report as op
full=models[primary]
leader=full
models={'Original':s,'Peak agree':anchor,'Experiment 147':full}
drop=(s>=0)&(full<0)
ref=val[s[val]>=0]
rows=[]
ix=np.r_[ref,te[drop[te]],blind[drop[blind]]]
grid=[(r,g) for r in (150,300,450) for g in (5,10,15)]
shape=np.zeros((len(s),len(grid)))
for i in ix:
    path=files[i] if i<blind[0] else paths[i-blind[0]]
    with Image.open(out.parent/path) as im:
        assert im.size==(900,900)
        gray=im.convert('L')
    for col,(r,g) in enumerate(grid):
        if g==5:
            v=np.asarray(gray.resize((r,r),Image.Resampling.BOX),float)
            energy=sum(a*a for a in np.gradient(v))
        tiles=energy.reshape(g,r//g,g,r//g).mean((1,3))
        shape[i,col]=1-np.sqrt(tiles).mean()/max(1e-9,np.sqrt(tiles.mean()))
for q in [.8,.85,.875,.9,.925,.95]:
    passes=shape>=np.quantile(shape[ref],q,axis=0)
    for title,mask in [(f'{r} / {g}',flag) for (r,g),flag in zip(grid,passes.T)]+[('Vote',passes.sum(1)>=5)]:
        z=np.where(drop&mask,s,full)
        if title=='Vote':models[f'Vote {q}']=z
        if title=='300 / 10' and q==.9:models['Experiment 155']=z
        rows.append([q,title,*[int(n) for j in [blind,te] for n in [hits(z,j)-hits(full,j),cost(z,j)-cost(full,j),at(z,j,cost(s,j))]]])
    print('Stability',rows[-1],sum(r[2:4]==[0,0] and r[5:7]==[4,0] for r in rows[-10:-1]))
leader=models['Vote 0.9']
models={'Original':s,'Peak agree':anchor,'Experiment 156':leader}
new=(s<0)&(leader>=0)
rows=[]
target=new&(op.leader<0)&(op.models['Highlights']>=0)
highlight=target.copy()
target=new&(op.models['Highlights']<0)&(anchor>=0)
ii=np.r_[replay[target[replay]],blind[target[blind]]]
values=np.zeros((len(s),3))
pic=Image.new('RGB',(960,320))
for i in np.r_[ref,ii,np.flatnonzero(highlight)]:
    path=files[i] if i<blind[0] else paths[i-blind[0]]
    with Image.open(out.parent/path) as im:
        if i in ii:pic.paste(im.resize((160,160)),(160*(list(ii).index(i)%6),160*(list(ii).index(i)//6)))
        a=np.asarray(im.convert('L').resize((300,300),Image.Resampling.BOX),float)
    energy=sum(t*t for t in np.gradient(a)).reshape(10,30,10,30).mean((1,3))
    coarse=a.reshape(15,20,15,20).mean((1,3))
    mid=a.reshape(75,4,75,4).mean((1,3))
    values[i]=np.sqrt(energy).mean()/max(np.sqrt(energy.mean()),1e-8),(mid.var()-coarse.var())/max(a.var(),1e-8),energy[2:8,2:8].sum()/max(energy.sum(),1e-8)
leader=np.where(highlight&(values[:,1]<np.median(values[ref,1])),s,leader)
models['Experiment 159']=leader
print('Cases',[(int(i),int(y[i]),*np.round(values[i],2)) for i in ii])
pic.save(out/'cases.jpg')
colors=np.zeros((len(s),4))
for i in np.r_[ref,replay[new[replay]],blind[new[blind]]]:
    path=files[i] if i<blind[0] else paths[i-blind[0]]
    with Image.open(out.parent/path) as im:
        rgb=np.asarray(im.convert('RGB').resize((300,300),Image.Resampling.BOX),float)/255
    r,g,b0=rgb.reshape(-1,3).T
    chrom=np.stack([r-g,(r+g)/2-b0],1)
    intensity=(r+g+b0)/3
    high=intensity>=np.quantile(intensity,.95)
    magnitude=np.linalg.norm(chrom,axis=1)
    colors[i]=magnitude.mean(),np.sqrt(chrom.var(0).sum()),np.linalg.norm(chrom[high].mean(0)-np.median(chrom,axis=0)),1-np.linalg.norm(chrom.mean(0))/max(magnitude.mean(),1e-9)
h=colors[:,3]
leader=np.where(target&(h<np.quantile(h[ref],.75)),s,leader)
models['Experiment 162']=leader
pending=(s<0)&(leader>=0)&~target
groups={'All':pending.copy()}
for label,stage in [('Calibrated',op.leader),('Highlights',op.models['Highlights']),('E75',prev),('E82',best),('E109',leader109),('E131',baseline),('Bright',full)]:
    groups[label]=pending&(stage>=0)
    pending&=~groups[label]
for label,group0 in groups.items():
    for q in [.25,.5,.75]:
        z=np.where(group0&(h<np.quantile(h[ref],q)),s,leader)
        title=f'{label} {q}'
        models[title]=z
        rows.append([title,*[int(n) for j in [blind,te] for n in [hits(z,j),cost(z,j),at(z,j,cost(s,j)),hits(z,j[s[j]<-1])]]])
leader=models['Highlights 0.5']
models={'Original':s,'Peak agree':anchor,'Experiment 164':leader}
gain=(leader>=0)&(s<0)
votes=np.zeros(len(s))
votes[ev]=np.mean(rates,0)/10
leader=leader.copy()
m=gain&(leader<.4)
leader[m]+=.2*votes[m]*(1-leader[m]/.4)
models['Experiment 165']=leader
assert not np.intersect1d(val,np.r_[te,blind]).size
rows=[]
later=gain&(op.leader<0)
old=np.load(out.parent/'keeper-stagefine/inputs.npz')
np.testing.assert_array_equal(s,old['s'])
print('Replay',result(old['leader'],val),result(leader,val),sum((leader[val]>=0)!=(old['leader'][val]>=0)))
for jj in [te,blind]:
    print('Drift',len(jj),sum((leader[jj]>=0)!=(old['leader'][jj]>=0)))
    for key,arr in [('leader',leader),('gain',gain),('later',later)]:arr[jj]=old[key][jj]
np.savez(out/'inputs.npz',leader=leader,gain=gain,later=later,anchor=anchor,files=np.array(files),s=s,y=y,val=val,te=te,blind=blind)
for early in [.5,.75,1.]:
    for weight in np.arange(0,11)/20:
        scale=np.where(later,weight,np.where(gain,early,1.))
        j=val[~y[val]&(scale[val]>0)]
        k=cost(s,val)-cost(leader,val[scale[val]==0])
        assert 0<k<len(j)
        cut=np.sort(leader[j]/scale[j])[::-1][k-1:k+1].mean()
        z=leader-cut*scale
        assert cost(z,val)==cost(s,val)
        title=f'{early} {weight}'
        models[title]=z
        rows.append([title,round(float(cut),4),*[int(n) for j in [val,blind,te] for n in [hits(z,j),cost(z,j),hits(z,j[s[j]<-1])]]])
print('Feasible',[r for r in rows if r[6]<=187 and r[9]<=45 and r[8]>=76])
primary='1.0 0.1'
html=header+"""<h1>Native selection replay</h1><p>First weight scales the logit penalty for early recoveries and second for later recoveries. Other images receive the full penalty. Each penalty is fitted on selection rejects to match 45 false positives then frozen across review and survey. The original head saw selection data and internal selection-dependent stages were recomputed with native spatial corrections. Evaluation logits and group assignments are frozen from experiment 168. This tests sensitivity of the final threshold estimate. Exploratory sweep on reused labels, uncalibrated scores and retrospective equal costs. Hard hits originally below 26.9%.</p>"""+table(['Early / late','Penalty','Selection','FP','Hard','Review','FP','Hard','Survey','FP','Hard'],rows)
stats=[]
for name,z in models.items():
    for n in [10,25,50,100]:
        ix=np.argsort(-z[blind])[:n]
        stats.append([name,n,int(keep[ix].sum()),*[round(100*ops[k][ix].mean(),1) for k in ['relief treatment','symmetry']]])
print('Tail',[row for row in stats if row[0] in (primary,'Experiment 109')])
html+=table(['Model','Top N','Hits','Relief %','Symmetry %'],stats)
survey=[[name,*result(z,te)] for name,z in models.items()]
print('Survey',survey)
html+='<h2>Survey</h2>'+table(['Model','Hits','Recovered','Lost','FP','Bias only','Equal FP','Hard'],survey)+'<h2>Blind reviews</h2>'
for name,z in models.items():print(name,result(z,blind))
u=models[primary][blind]
v=leader[blind]
sheet=Image.new('RGB',(800,480))
for row,(title,mask) in enumerate([('New keepers',keep&(v<0)&(u>=0)),('Lost keepers',keep&(v>=0)&(u<0)),('Removed false positives',~keep&(v>=0)&(u<0))]):
    html+=f'<h2>{title} versus experiment 165 · {mask.sum()}</h2><article>'
    ids=np.flatnonzero(mask)
    for col,i in enumerate(ids[np.argsort(-abs(u[ids]-v[ids]))[:5]]):
        path=paths[i]
        sheet.paste(Image.open(out.parent/path).resize((160,160)),(160*col,160*row))
        html+=f'<div><a href="{path}"><img src="{path}"></a>{expit(v[i]):.2%} → {expit(u[i]):.2%}</div>'
    html+='</article>'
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
z=models[primary]
extra='<h2>Survey comparison at selection cutoff</h2>'
pic=Image.new('RGB',(800,480))

for row,(label,mask) in enumerate([('Survey gains',y&(leader<0)&(z>=0)),('Survey losses',y&(leader>=0)&(z<0)),('Removed survey false positives',~y&(leader>=0)&(z<0))]):
    ix=te[mask[te]]
    extra+=f'<h2>{label} vs experiment 165 · {len(ix)}</h2><article>'
    for col,i in enumerate(ix[np.argsort(-abs(z[ix]-leader[ix]))]):
        path=files[i]
        if col<5:pic.paste(Image.open(out.parent/path).resize((160,160)),(160*col,160*row))
        extra+=f'<div><a href="{path}"><img src="{path}"></a>{expit(leader[i]):.1%} → {expit(z[i]):.1%}</div>'
    extra+='</article>'
pic.save(out/'changes.jpg')
report=out.parent/(out.name+'.html')
report.write_text(report.read_text().replace('</html>',extra+'</html>'))
