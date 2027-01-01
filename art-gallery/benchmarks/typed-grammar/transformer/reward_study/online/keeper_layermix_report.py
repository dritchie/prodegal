from keeper_opbias_report import *
from keeper_opaudit import attach
out=out.parent/'keeper-layermix'
out.mkdir(exist_ok=True)
data=np.load(out.parent/'keeper-selectreplay/inputs.npz')
for key in ['s','y','val','te','blind']:np.testing.assert_array_equal(data[key],globals()[key])
leader,later,files=[data[k] for k in ['leader','later','files']]
models={'Original':s,'Peak agree':anchor,'Experiment 165':leader}
neg=val[~y[val]]
rows=[]
cache=np.load(out.parent/'keeper-flowlift/inputs.npz')
base,flow,near=[cache[k] for k in ['base','flow','near']]
models['178']=base
ev=np.r_[val,te,blind]
from itertools import combinations
x=enc['parts'].astype(float)
x=(x-x[val].mean(0))/x[val].std(0)
names=[f'{e}{i}' for i in range(5) for e in ['TIPS','SigLIP']]
early=np.arange(1500)
late=early+1500
from scipy.optimize import linear_sum_assignment
def match(j):
    a,b=j[~keep[j]],j[keep[j]]
    distance=abs(s[blind[a],None]-s[blind[b]][None,:])
    ix,iy=linear_sum_assignment(np.where(distance<=.1,distance,1000))
    ok=distance[ix,iy]<=.1
    print('Matches',ok.sum(),distance[ix[ok],iy[ok]].mean())
    return np.r_[a[ix[ok]],b[iy[ok]]]
def gap(d,j,m):
    v=d[blind[j]]
    return sum(w*(v[m[j]&(other[j]==b)].mean()-v[~m[j]&(other[j]==b)].mean()) for b,w in enumerate(weights))
diag=[]
signals=[]
for key in ['relief treatment','symmetry']:
    m=~keep
    ids=np.flatnonzero(ops[key]&(base[blind]>=0))
    other=ops["symmetry" if key=="relief treatment" else "relief treatment"]
    weights=np.bincount(other[ops[key]].astype(int))/ops[key].sum()
    def stratified(ix):
        groups=[match(ix[other[ix]==b]) for b in [0,1]]
        print(key,weights,[len(g)//2 for g in groups])
        assert all(len(g)>0 for g in groups)
        return np.concatenate(groups)
    train=stratified(ids[ids<1500])
    test=stratified(ids[ids>=1500])
    bank=[]
    for i,k in combinations(range(10),2):
        d=x[:,i]-x[:,k]
        d-=np.cov(d[val],s[val])[0,1]/np.var(s[val],ddof=1)*(s-s[val].mean())
        d/=d[val].std()
        if gap(d,train,m)<0:i,k,d=k,i,-d
        bank.append((gap(d,train,m),i,k,d))
    bank.sort(key=lambda item:-item[0])
    pooled={}
    for n in [1,5,15,45]:
        d=np.mean([item[-1] for item in bank[:n]],axis=0)
        d/=d[val].std()
        pooled[n]=d
        diag.append([key,n,*[v for j in [train,test] for v in (int(m[j].sum()),round(gap(d,j,m),3))]])
    signals.append(pooled)
print('Signals',diag)
for n in [5,15,45]:
    for name,d in [('Paint',signals[0][n]),('Symmetry',signals[1][n]),('Both',(signals[0][n]+signals[1][n])/2)]:
        z=base-np.maximum(0,base-np.log(1.5))*(1-np.exp(-.35*np.maximum(d,0)))
        assert np.array_equal(z>=0,base>=0)
        models[f'{name} {n}']=z
primary='Both 45'
for name,z in models.items():
    for n in [10,25,50]:
        j=np.argsort(-z[blind])[:n]
        rows.append([name,n,keep[j].sum(),*[int(ops[k][j].sum()) for k in ['relief treatment','symmetry']],round(expit(z[blind[j[0]]]),4)])
        if name in ('178',primary):print('Top',rows[-1])
html=header+"""<h1>197 · Prevalence-adjusted score-matched layer contrasts within operation groups</h1><p>Among positive 178 predictions containing each operation, match false positives to keepers without replacement within 0.1 original logits separately per archive, maximizing pair count then minimizing total distance. Match exactly on presence of the other operation and weight stratum gaps by pooled conditional draw frequencies in both archives. Orient each contrast toward higher false positive means in the early archive. Average the strongest N contrasts and rescale to unit selection deviation. Both averages the two operation signals at strength 0.35. Check the same contrast on the later archive. Standardize layers and remove linear association with original logits using selection. Simulate compression above 60% for all images using exp(−strength × positive contrast). Operation tags are only used for screening. Reused labels, retrospective equal FP and hard hits originally below 26.9%.</p>"""+table(["Operation","N","Early pairs","Gap","Late pairs","Gap"],diag)+table(["Rule","Top","Hits","Paint","Symmetry","Maximum probability"],rows)
sheet=Image.new('RGB',(800,320))
for row,(label,v) in enumerate([('178',base),(primary,models[primary])]):
    html+=f'<h2>{label} · top 50 false positives</h2><article>'
    top=np.argsort(-v[blind])[:50]
    for col,i in enumerate(top[~keep[top]][:5]):
        path=paths[i]
        sheet.paste(Image.open(out.parent/path).resize((160,160)),(160*col,160*row))
        html+=f'<div><a href="{path}"><img src="{path}"></a>{expit(base[blind[i]]):.1%} → {expit(models[primary][blind[i]]):.1%}</div>'
    html+='</article>'
sheet.save(out/'review.jpg')
for label,j in [('Review',blind),('Survey',te)]:
    metrics=[[k,*result(v,j)] for k,v in models.items()]
    print(next(x for x in metrics if x[0]==primary))
    html+=f'<h2>{label}</h2>'+table(['Model','Hits','Recovered','Lost','FP','Bias only','Equal FP','Hard'],metrics)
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
