from keeper_opbias_report import *
from keeper_opaudit import attach
out=out.parent/'keeper-headsofttail'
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
bank={}
for name,file in [('SigLIP','headcut'),('TIPS','tipscut')]:
    a=np.load(out.parent/f'keeper-{file}/scores.npz')
    np.testing.assert_array_equal(a['settings'],np.arange(-1,12))
    for i,d in enumerate(a['d'].T[1:]):
        r=(d-d[val].mean())/d[val].std()
        gaps=[]
        for j in [np.arange(1500),np.arange(1500,3000)]:
            for op in ['relief treatment','symmetry']:
                m=ops[op][j]
                v=r[blind[j]]
                gaps.append(v[m].mean()-v[~m].mean())
        title=f'{name} {i}'
        bank[title]=r
        rows.append([title,*np.round(gaps,4)])
def score(v,j):
    weights=expit(v[j])**6
    weights/=weights.sum()
    err=sum(abs(weights@ops[key][j]-ops[key][j].mean()) for key in ['relief treatment','symmetry'])
    return err,weights@keep[j]
early=np.arange(1500)
late=np.arange(1500,3000)
def adjust(a,b,t):
    r=np.clip((bank[a]+bank[b])/2,-2,2)
    return base*np.exp(t*r*(base>0))
pairs=[(a,b,adjust(a,b,.15)[blind]) for a in list(bank)[:12] for b in list(bank)[12:]]
def select(groups):
    pool=[]
    for a,b,v in pairs:
        improvements=[score(base[blind],j)[0]-score(v,j)[0] for j in groups]
        if min(improvements)>0 and all(score(v,j)[1]>=score(base[blind],j)[1] for j in groups):
            pool.append((min(improvements),a,b))
    return sorted(pool,reverse=True)
def combine(pool):
    if not pool:return base.copy()
    return np.mean([adjust(a,b,.15) for _,a,b in pool],axis=0)
pool=select([early,late])
print('Pool',pool)
models['Full screen']=combine(pool)
html=header+"""<h1>190 · Continuous upper-tail weighting</h1><p>Average simulated scores from the 144 pairs in experiment 188 that reduce summed absolute operation share deviations from local draw rates in both archives without reducing weighted keeper share in either. Each draw receives weight proportional to its sigmoid score to the sixth power. Repeat leaving every fifth draw out, scoring each excluded fold with the remaining screen. Fall back to 178 if none qualify. Survey uses mean fold scores. Reused data and archive-specific selection. Equal FP retrospective. Hard hits originally below 26.9%.</p>"""
folds=[]
rows=[]
for k in range(5):
    subset=select([j[j%5!=k] for j in [early,late]])
    folds.append(combine(subset))
    rows.append([k,len(subset),', '.join(a+' + '+b for _,a,b in subset)])
print('Folds',[r[1] for r in rows])
html+=table(['Excluded fold','Pairs','Members'],rows)
v=np.mean(folds,axis=0)
for k,z in enumerate(folds):v[blind[k::5]]=z[blind[k::5]]
primary='Crossfit'
models[primary]=v
rows=[]
for name,v in models.items():
    rows.append([name,*[round(float(x),5) for j in [early,late] for x in score(v[blind],j)]])
print('Scores',rows)
html+=table(['Model','Early error','Keeper share','Late error','Keeper share'],rows)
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
    print(metrics[-1])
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
