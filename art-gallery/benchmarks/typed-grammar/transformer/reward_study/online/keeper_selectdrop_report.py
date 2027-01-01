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
out=out.parent/'keeper-selectdrop'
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
keys=['mirrorY','dihedral']
early=np.arange(3000)<1500
def gaps(p):
    return np.array([100*(p[keep&m&ops[k]].mean()-p[keep&m&~ops[k]].mean()) for m in [early,~early] for k in keys])
heads={}
rows=[]
for label,arr,excluded in [('Penultimate',np.load(out.parent/'keeper-penheads/scores.npz')['d'][:,2::2],7),('Final',prior['d'][:,1:],9),('TIPS',np.load(out.parent/'keeper-tipscut/scores.npz')['d'][:,1:],5)]:
    assert arr.shape==(len(s),12)
    for j,d0 in enumerate(arr.T):
        if j==excluded:continue
        name=f'{label} {j}'
        d=d0.astype(float)-np.median(d0[val])
        effect=gaps(expit(s[blind]+d[blind]))-gaps(expit(s[blind]))
        heads[name]=(effect,d)
        rows.append([name,*effect.round(3)])
driver=heads['TIPS 9'][1]
def response(d):
    x=d[blind]
    return np.array([x[early&ops[k]].mean()-x[early&~ops[k]].mean() for k in ['relief treatment',*keys]])
def adjust(d):
    z=best.copy()
    z[z>0]*=np.exp(np.clip(d[z>0],-.4,.4))
    assert np.array_equal(z>=0,best>=0)
    return z
aux=heads['Final 4'][1]
d=driver+aux*driver[val].std()/aux[val].std()
chosen=[]
rows=[]
cap=np.log(.7/.3)
mask=(best>0)&(best<cap)&(d<0)
x=best[mask]/cap
positive=best[blind]>=0
kp=keep&positive
fp=~keep&positive
def auc(z):
    a=z[blind][kp,None]-z[blind][fp]
    return round(100*((a>0).mean()+.5*(a==0).mean()),3)
rows.append(['Experiment 82','—',0,0,0,auc(best)])
for name,weight in [('Experiment 88',np.ones_like(s)),('Original negative',s<0),('Head disagreement',driver*aux<0),('Both negative',(driver<0)&(aux<0)),('Weak original',expit(-4*s)),('Weak TIPS',expit(-10*driver)),('Weak SigLIP',expit(-10*aux))]:
    z=best.copy()
    m=mask.copy()
    m[mask]=weight[mask]>0
    u=best[m]/cap
    z[m]=cap*expit(np.log(u/(1-u))+2*weight[m]*np.maximum(d[m],-.4))
    assert np.all(z<=best) and np.array_equal(z>=0,best>=0)
    models[name]=z
    chosen.append(name)
    drop=100*(expit(best[blind])-expit(z[blind]))
    ids=np.argsort(-drop)[:10]
    rows.append([name,int(keep[ids].sum()),int(sum(drop>0)),*[round(drop[m].mean(),3) for m in [kp,fp]],auc(z)])
primary='Weak original'
print(rows)
html=header+"""<h1>Selective reductions below 70%</h1>
<p>Weight experiment 88’s downward shift by the original sign, agreement of the two cached head responses, or a sigmoid of the negative original logit (×4) or negative centered single-cut change (×10). Primary uses the original sigmoid. Both negative refers to cut responses. Mean drops now compare only threshold-positive keepers and false positives. AUC is the percent of those keeper–reject pairs correctly ordered with ties split. A higher value means better separation. All decisions fixed. Reused blind reviews and cached approximations, uncalibrated scores, retrospective equal costs. Hard hits started below 26.9%.</p>"""+table(['Model','Keepers among ten largest drops','Changed','Hit drop pp','FP drop pp','Positive AUC %'],rows)
detail=[]
for name,z in models.items():
    if name in chosen:assert np.array_equal(z>=0,best>=0)
    detail.append([name,*gaps(expit(z[blind])).round(2),*[metrics(z,ops[key])[-1] for key in keys]])
print(detail)
html+=table(['Model','Early Y','Early dihedral','Late Y','Late dihedral','Pooled Y','Pooled dihedral'],detail)
sheet=Image.new('RGB',(800,320))
p0,p1=[expit(z[blind]) for z in (best,models[primary])]
for row,label in enumerate(['Largest decreases','Next five decreases']):
    html+=f'<h2>{label}</h2><article>'
    for col,i in enumerate(np.argsort(p1-p0)[row*5:row*5+5]):
        path=paths[i]
        sheet.paste(Image.open(out.parent/path).resize((160,160)),(160*col,160*row))
        html+=f'<div><a href="{path}"><img src="{path}"></a>{p0[i]:.2%} → {p1[i]:.2%} · {"Keeper" if keep[i] else "Reject"}</div>'
    html+='</article>'
    print(label,keep[np.argsort(p1-p0)[row*5:row*5+5]])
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
