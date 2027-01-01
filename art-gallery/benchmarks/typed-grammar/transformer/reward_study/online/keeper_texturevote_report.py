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
out=out.parent/'keeper-texturevote'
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
eligible_ids=np.flatnonzero((previous[blind]<0)&(votes[blind]>0))
for i in eligible_ids:
    with Image.open(out.parent/paths[i]) as im:
        im=im.convert('L')
        assert im.size==(900,900)
        var=np.array([np.asarray(im.resize((side,side),Image.Resampling.BOX)).var() for side in [900,300,100,25,5]])
        bands[i]=np.sqrt(np.maximum(0,-np.diff(var))/max(var[0],1e-8))
rows=[]
for key,f in [('Fine',bands[:,0]),('Small',bands[:,1]),('Joint',np.hypot(bands[:,0],bands[:,1]))]:
    cut=np.median(f[base[blind]>0])
    rows.append([key,round(cut,3),*[round(f[i],3) for i in eligible_ids if votes[blind[i]]==8]])
    for n in [5,8]:
        z=prev.copy()
        ids=blind[eligible_ids]
        ids=ids[(votes[ids]>=n)&(f[eligible_ids]<=cut)&(prev[ids]<0)]
        z[ids]=np.minimum(.04,np.sort(bank[:,ids],axis=0)[-n])
        models[f'{key} {n}']=z
print(rows)
primary='Small 8'
html=header+"""<h1>Can texture distinguish unanimous corrections?</h1><p>Start from experiment 75. Test crossings from experiment 80 supported by at least five or all eight variants. Require texture at or below the median among positive Block 10 draws. Fine and Small measure normalized contrast lost from 900 to 300 and 300 to 100 pixels. Joint uses their Euclidean norm. Primary uses Small and unanimity. The table lists the three unanimous candidates in archive order. Prior visual inspection motivated this test. The reference distribution uses unlabeled blind scores. Exploratory reused reviews, uncalibrated scores and retrospective costs. Hard hits started below 26.9%. Texture tested on blind images only.</p>"""+table(['Band','Median',*[str(i)+(' keeper' if keep[i] else ' reject') for i in eligible_ids if votes[blind[i]]==8]],rows)
for name,z in models.items():print(name,result(z,blind))
u=models[primary][blind]
v=prev[blind]
sheet=Image.new('RGB',(800,480))
for row,(title,mask) in enumerate([('New keepers',keep&(v<0)&(u>=0)),('Lost keepers',keep&(v>=0)&(u<0)),('New false positives',~keep&(v<0)&(u>=0))]):
    html+=f'<h2>{title} versus experiment 75 · {mask.sum()}</h2><article>'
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
