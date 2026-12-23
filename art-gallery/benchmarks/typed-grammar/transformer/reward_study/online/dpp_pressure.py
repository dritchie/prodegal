"""Fixed candidate replay. No disk information enters the reward."""
from pathlib import Path
import numpy as np,json
import keeper_dpp as k
from keeper_versions import scores,sigmoid
D=k.D;O=k.O
def pool(s,review):
    root=D/(('eval' if review else 'dpp-audit' if s==1250 else 'audit')+str(s))
    rows=k.read(O/(('trends' if review else 'dpp-audit' if s==1250 else 'audit')+str(s))/'data.json')['rows']
    data={r['name']:r for r in rows if not review or 'vote' in r}
    x=[];q=[];rr=[]
    for j in range(3):
        key=f'{s}-{j}' if review else str(s+j)
        f=np.load(root/(('' if review else 'features-')+key+'.npz'))
        for i,idx in enumerate(f['valid']):
            name=f'{key}-{idx}'
            if name not in data:continue
            r=data[name]
            h,v=k.dinodata[f'runs/keeper-{"dpp" if s==1250 else "e10.v3"}-{s}/{name}.webp']
            assert r['digest']==h
            x.append(v);q.append(f['tips'][i]);rr.append(r)
    assert len(rr)==len(data)
    pred=scores(np.array(q,float),1001)
    preds={n:sigmoid(pred[n]) for n in ['R0 linear','through-1000 linear']}
    disk=np.array([bool(k.re.search(r'map_hyperbolic\(\d+,disk,',r['code'])) for r in rr])
    return k.norm(x),disk,preds,rr
def run(centered=False):
    k.dinodata={}
    for name in ['dino','dino1250']:
        z=np.load(D/f'dpp/{name}.npz')
        k.dinodata.update(zip(z['keys'],zip(z['hashes'],z['x'][:,1])))
    result={}
    if centered:mean=pool(1000,False)[0].mean(0)
    for s in [1000,2500,1250]:
        X,d,q,r=pool(s,False);Y,h,p,b=pool(s,True)
        assert not set(i['digest'] for i in r)&set(i['digest'] for i in b)
        y=np.array([i['vote'][1]=='Kept' for i in b],int)
        print(s,len(y),y.sum(),d.sum(),h.sum())
        if centered:X,Y=k.norm(X-mean),k.norm(Y-mean)
        gram=X@X.T;cross=Y@X.T
        mixes=[0,.05,.1,.15,.2,.25]+([.5,.75] if s==2500 else [])
        rng=np.random.default_rng(s)
        sets=[]
        for _ in range(48):
            a,c=rng.permutation(np.flatnonzero(d)),rng.permutation(np.flatnonzero(~d))
            sets.append([np.r_[a[:round(127*f)],c[:127-round(127*f)]] for f in mixes]+[rng.choice(len(X),127,replace=False)])
        for head in q:
            if head!='R0 linear' and s==1000:continue
            for power in [1,.75,.5,.375,.25]:
                vals=[]
                for batch in sets:
                    m=[]
                    for ix in batch:
                        assert len(ix)==127
                        w=(q[head][ix]/.1)**(power/2)
                        inv=np.linalg.inv(np.eye(len(ix))+gram[np.ix_(ix,ix)]*w*w[:,None])
                        c=cross[:,ix]*w
                        m.append(np.log1p((p[head]/.1)**power*(1-((c@inv)*c).sum(1))))
                    vals.append(m)
                vals=np.array(vals)
                gap=(vals[:,:,h].mean(2)-vals[:,:,~h].mean(2)).mean(0)/vals.std(2).mean(0)
                mu=vals[:,-1].mean(0)
                info=k.summary(y,mu,h)
                print(head,power,np.round(gap,2),round(info['ap'],3),info['kept'],info['disks'],flush=True)
                result.setdefault(s,[]).append(dict(head=head,power=power,mix=mixes,gaps=gap[:-1].tolist(),**info))
    (O/'dpp'/('centered.json' if centered else 'pressure.json')).write_text(json.dumps(result))
if __name__=='__main__':
    import sys
    run('--centered' in sys.argv)
