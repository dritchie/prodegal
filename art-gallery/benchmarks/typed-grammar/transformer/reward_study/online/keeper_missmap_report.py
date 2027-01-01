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
out=out.parent/'keeper-missmap'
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
start=models['Symmetry 0.25 0.85']
models={'Original':s,'Peak agree':anchor,'Experiment 82':best,'Experiment 98':start}
html=header+"""<h1>Where are the remaining keeper misses?</h1><p>Experiment 98, unchanged. Score bands include the lower endpoint. Compare each miss to the five closest rejected images below 50% by logit in the same archive, with replacement across misses. Win rates above 50% indicate a larger response on misses. Cut signals are standardized changes after isolated attention head removal, averaged within each bank. Encoder totals use original contributions. These conditional associations are exploratory. Reused reviews, uncalibrated scores, retrospective costs. Hard hits and hard misses started below 26.9% on the original model. Survey lacks texture reranking and the final image rescue.</p>"""
parts=enc['parts'].reshape(-1,5,2).sum(1)
features={'Original':s,'TIPS total':parts[:,0],'SigLIP total':parts[:,1],**{k+' cuts':v.mean(1) for k,v in signals.items()},'Cut spread':np.hstack(list(signals.values())).std(1),'Contrast':std,'Brightness':mean}
groups=[('Early',blind[:1500]),('Late',blind[1500:]),('Survey',te)]
rates=[]
for name,i in groups:
    m=i[(start[i]<0)&y[i]]
    n=i[(start[i]<0)&~y[i]]
    j=n[np.argsort(abs(start[m,None]-start[n]),axis=1)[:,:5]]
    row=[name,len(m),int((s[m]<-1).sum()),round(abs(start[m,None]-start[j]).mean(),3)]
    for f in features.values():
        diff=f[m,None]-f[j]
        row.append(round(100*((diff>0).mean()+.5*(diff==0).mean()),1))
    rates.append(row)
print(rates)
html+=table(['Archive','Misses','Hard','Mean distance',*features],rates)
sheet=Image.new('RGB',(800,640))
p=expit(start[blind])
rows=[]
gallery=''
for row,(lo,hi) in enumerate([(.4,.5),(.269,.4),(.1,.269),(0,.1)]):
    band=(p>=lo)&(p<hi)
    ids=np.flatnonzero(band&keep)
    ids=ids[np.argsort(-p[ids])]
    rows.append([f'{lo:.1%} to {hi:.1%}',len(ids),int((ids<1500).sum()),int((ids>=1500).sum()),int((band&~keep).sum()),int((s[blind[ids]]<-1).sum()),*[int(ops[k][ids].sum()) for k in ['relief treatment','symmetry']]])
    gallery+=f'<h2>{lo:.1%} to {hi:.1%}</h2><article>'
    for i in ids:
        path=paths[i]
        gallery+=f'<div><a href="{path}"><img loading="lazy" src="{path}"></a>#{i} · {expit(s[blind[i]]):.1%} → {p[i]:.1%}</div>'
    gallery+='</article>'
    for col,i in enumerate(ids[np.linspace(0,len(ids)-1,min(5,len(ids)),dtype=int)]):
        sheet.paste(Image.open(out.parent/paths[i]).resize((160,160)),(160*col,160*row))
print(rows)
assert sum(r[1] for r in rows)==154
sheet.save(out/'review.jpg')
html+=table(['Score','Misses','Early','Late','Rejects','Hard','Paint','Symmetry'],rows)+gallery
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
attach(out,models,'Experiment 98')
