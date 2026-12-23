"""Score-matched errors on voted Floor draws. Positive gaps mean more keepers."""
import numpy as np
from keeper_versions import d,out,read,save
steps=[1250,1500,1750,3620]
def ballot(step,head):
    z=np.load(d/f'eval-floor{step}/floor-scores.npz')
    p=read(d/f'eval-floor{step}/predictions.json')
    assert list(z['hashes'])==[r['sha'] for r in p]
    scores=z['logits'][list(z['names']).index(head)]
    rows=[r for r in read(out/f'trends-floor{step}/data.json')['rows'] if r.get('vote')]
    for r in rows:
        i=r['vote'][0]-1
        assert p[i]['name']==r['name']
        r['logit']=scores[i]
    return sorted(rows,key=lambda r:r['logit'])
def scan(current):
    sets=[ballot(s,'Floor 1750 MoE' if current else 'through-1000 linear') for s in ([3620] if current else steps)]
    a=sum(sets,[])
    ops=sorted({k for r in a for k in r['ops']})
    factors={k:np.array([k in r['ops'] for r in a]) for k in ops}
    factors['both relief types']=factors['relief']&factors['cross_relief']
    factors['any relief']=factors['relief']|factors['cross_relief']
    for k in 'nodes depth layers maps nn light contrast chroma edge coarse active dark bright'.split():
        factors['higher '+k]=np.concatenate([[x[k]>np.median([r[k] for r in g]) for x in g] for g in sets])
    factors={k:v for k,v in factors.items() if .1<=v.mean()<=.9}
    x=np.array(list(factors.values()),float).T
    y=np.array([r['vote'][1]=='Kept' for r in a],float)
    rng=np.random.default_rng(3620)
    values=[]
    for g in sets:
        v=np.zeros((5001,x.shape[1]))
        denom=np.zeros(x.shape[1])
        for b in np.array_split(np.arange(len(g)),10):
            f=x[b]-x[b].mean(0)
            v[0]+=y[b]@f
            v[1:]+=rng.permuted(np.tile(y[b],(5000,1)),axis=1)@f
            denom+=(f*f).sum(0)
        values.append(v/np.maximum(denom,1))
        x=x[len(g):]; y=y[len(g):]
    m=values[-1] if current else values[-1]-np.mean(values[:-1],axis=0)
    z=np.abs(m)/np.maximum(m.std(0),1e-9)
    result=[]
    for j in np.argsort(-z[0]):
        result.append([list(factors)[j],*[float(v[0,j]) for v in values],float(m[0,j]),float(np.mean(z[:,j]>=z[0,j])),float(np.mean(z.max(1)>=z[0,j]))])
    print(len(result),result[:5])
    return result
if __name__=='__main__':
    save(out/'floor-errors3620.json',dict(current=scan(True),change=scan(False)))
