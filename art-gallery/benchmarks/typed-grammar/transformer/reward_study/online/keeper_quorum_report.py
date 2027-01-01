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
out=out.parent/'keeper-quorum'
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
rows=[]
for n in range(1,9):
    row=[n]
    for i in [blind,te]:
        m=i[(previous[i]<0)&(votes[i]==n)]
        row.extend([y[m].sum(),(~y[m]).sum()])
    rows.append(row)
    z=previous.copy()
    restore=(previous<0)&(votes>=n)
    z[restore]=np.minimum(.04,np.sort(bank[:,restore],axis=0)[-n])
    assert np.array_equal(np.argsort(-previous[blind])[:50],np.argsort(-z[blind])[:50])
    models[f'At least {n}']=z
print(rows)
primary='At least 8'
html=header+"""<h1>Do the eight positive corrections agree?</h1>
<p>Count how many <a href="keeper-asym.html">experiment 79</a> variants move each experiment 69 negative to 50% or higher. Restore only crossings meeting the quorum, using the weakest qualifying logit among the required votes capped at 0.04. Primary requires unanimity. The first table counts exact vote totals, subsequent tables use cumulative thresholds. These variants share inputs and corrections. Reused reviews and uncalibrated scores. Survey omits texture and disagreement reranking. Equal costs retrospective. Hard hits started below 26.9%.</p>"""+table(['Exact votes','Blind keepers','Blind rejects','Survey keepers','Survey rejects'],rows)
survey=[[name,*result(z,te)] for name,z in models.items() if name not in ('Block 10','Combined')]
print('Survey',survey)
html+='<h2>Survey</h2>'+table(['Model','Hits','Recovered','Lost','FP','Bias only','Equal FP','Hard'],survey)+'<h2>Blind reviews</h2>'
for name,z in models.items():print(name,result(z,blind))
u=models[primary][blind]
v=previous[blind]
sheet=Image.new('RGB',(800,480))
for row,(title,mask) in enumerate([('New keepers',keep&(v<0)&(u>=0)),('Lost keepers',keep&(v>=0)&(u<0)),('New false positives',~keep&(v<0)&(u>=0))]):
    html+=f'<h2>{title} versus experiment 69 · {mask.sum()}</h2><article>'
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
