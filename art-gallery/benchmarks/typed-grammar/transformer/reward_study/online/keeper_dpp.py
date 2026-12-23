"""Counterfactual collection reward replay. Run from reward_study. No policy writes."""
import json,re,time
from pathlib import Path
import numpy as np
D=Path('online/keeper_e10_live')
O=Path('../../../../dist/graph-training/rloo/keeper-e10/live')
ROOT=O/'dpp'
STEPS=list(range(1000,2501,250))
MIX=[0,.1,.25,.5,.75,.9,1.]
LAM=np.array([.1,1.,10.,100.])
def read(f):return json.loads(f.read_text())
def norm(x):
    x=np.asarray(x,float)
    return x/np.linalg.norm(x,axis=1,keepdims=True)
def kernels(z,dino):
    a,b=np.split(z['tips'],2,axis=1)
    return {'TIPS + DINOv2':np.hstack([norm(a),norm(dino[:,1])])/np.sqrt(2),
            'SigLIP2 pool':norm(z['sig']),'SigLIP2 patches':norm(b),'TIPS patches':norm(a),
            'TIPS + SigLIP2':norm(z['tips']),'DINOv2 CLS':norm(dino[:,0]),'DINOv2 patches':norm(dino[:,1])}
def load(step,blind=False):
    d=D/(('eval' if blind else 'audit')+str(step))
    if blind:
        plan=read(d/'plan.json')
        votes=read(d/'votes.json')
        assert votes['hashes']==[x['sha'] for x in plan]
        rows={r['name']:dict(name=r['name'],digest=r['digest'],num=i+1,keep=i in votes['keepers']) for i,r in enumerate(plan) if r['policy']==step}
        for r in read(O/f'trends{step}/data.json')['rows']:
            if r['name'] in rows:rows[r['name']].update(code=r['code'],score=r['score'])
    else:rows={r['name']:r for r in read(O/f'audit{step}/data.json')['rows']}
    dat=[];din=[];rr=[]
    for j in range(3):
        key=f'{step}-{j}' if blind else str(step+j)
        z=np.load(d/((key if blind else 'features-'+key)+'.npz'))
        for i,n in enumerate(z['valid']):
            name=f'{key}-{n}'
            if name not in rows:continue
            r=rows[name]
            h,f=dinodata[f'runs/keeper-e10.v3-{step}/{name}.webp']
            assert h==r['digest']
            din.append(f);rr.append(r)
            dat.append((z['sig'][i],z['tips'][i]))
    assert len(rr)==len(rows)
    x=kernels(dict(zip(('sig','tips'),map(np.stack,zip(*dat)))),np.stack(din))
    q=np.array([r['score'] for r in rr])
    assert min(q)>0
    disk=np.array([bool(re.search(r'map_hyperbolic\(\d+,disk,',r['code'])) for r in rr])
    return rr,x,q,disk

def marginal(gram,q,scale=1.,power=1):
    # For a policy update, logdet(S) - logdet(S without i), all i in one solve.
    w=np.sqrt(scale*(q/.1)**power)
    return -np.log(np.diag(np.linalg.inv(np.eye(len(q))+w[:,None]*gram*w)))
def add_one(k,c,q,u,power):
    # Independent candidates, fixed context. Eigenvalues shared across ridge strengths.
    w=(q/.1)**(power/2)
    e,v=np.linalg.eigh(w[:,None]*k*w)
    proj=(c@(w[:,None]*v))**2
    residual=1-proj@(1/(e[:,None]+1/LAM))
    assert residual.min()>-1e-6
    return np.log1p(np.maximum(residual,0)*LAM*(u[:,None]/.1)**power)
def ap(y,s):
    t=y[np.argsort(-s)]
    return float((np.cumsum(t)/np.arange(1,len(t)+1)@t)/t.sum())
def summary(y,s,disk):
    top=s.argsort()[-40:]
    return dict(ap=ap(y,s),kept=int(y[top].sum()),disks=int(disk[top].sum()),gap=float((s[disk].mean()-s[~disk].mean())/s.std()))
def run(reps=64):
    global dinodata
    z=np.load(D/'dpp/dino.npz')
    dinodata=dict(zip(z['keys'],zip(z['hashes'],z['x'])))
    ROOT.mkdir(exist_ok=True)
    result={};rng=np.random.default_rng(250031)
    for step in STEPS:
        rr,x,q,disk=load(step)
        data=result[str(step)]=dict(n=len(rr),disk=int(disk.sum()),quality=float(q.mean()),models={})
        ix=[rng.choice(len(q),128,replace=False) for _ in range(reps)]
        if step in [1000,2500]:
            voters,xx,u,dd=load(step,True)
            assert not set(r['digest'] for r in rr)&set(r['digest'] for r in voters)
            y=np.array([r['keep'] for r in voters],int)
            data['baseline']=summary(y,u,dd)
            data['ballot']=[dict(num=r['num'],quality=r['score'],disk=bool(d),keep=bool(r['keep']),file=r['digest']) for r,d in zip(voters,dd)]
            if step==2500:
                vv=np.load(D/'audit2500/replay.npz')['v']
                distance=1-np.partition(xx['SigLIP2 pool']@vv.T,-5,axis=1)[:,-5:].mean(1)
                old=(u-.040416215)/.058100235+.5*np.clip((distance-.0764724463)/.0273708254,-2,1)
                data['old']=summary(y,old,dd)
                mixes=[]
                for _ in range(reps):
                    a,b=rng.permutation(np.where(disk)[0]),rng.permutation(np.where(~disk)[0])
                    mixes.append([np.r_[a[:round(127*p)],b[:127-round(127*p)]] for p in MIX])
        for name,X in x.items():
            gram=X@X.T
            if step in [1000,2500]:cross=xx[name]@X.T
            for power in [1,2]:
                info=data['models'][name+' / '+str(power)]=[]
                utilities=[];credits=[]
                for ids in ix:
                    k=gram[np.ix_(ids,ids)]
                    w=(q[ids]/.1)**(power/2)
                    e=np.linalg.eigvalsh(w[:,None]*k*w)
                    utilities.append(np.log1p(e[:,None]*LAM).sum(0)/128)
                    if step in [1000,2500]:credits.append(add_one(k[:-1,:-1],cross[:,ids[:-1]],q[ids[:-1]],u,power))
                if step==2500:
                    curves=[]
                    for sets in mixes:
                        row=[]
                        for ids in sets:
                            v=add_one(gram[np.ix_(ids,ids)],cross[:,ids],q[ids],u,power)
                            row.append(np.stack([v[dd].mean(0),v[~dd].mean(0),v.std(0)]))
                        curves.append(row)
                    avg=np.mean(curves,0)
                for i,lam in enumerate(LAM):
                    rec=dict(scale=float(lam),utility=float(np.mean(utilities,0)[i]))
                    info.append(rec)
                    if step not in [1000,2500]:continue
                    sc=np.array(credits)[:,:,i]
                    mu=sc.mean(0)
                    rec.update(summary(y,mu,dd),scores=mu.tolist(),batchAP=float(np.mean([ap(y,s) for s in sc])))
                    if step==2500:
                        rec.update(curve=avg[:,:,i].tolist())
        print(step,len(rr),flush=True)
    (ROOT/'data.json').write_text(json.dumps(dict(steps=result,mix=MIX,reps=reps),allow_nan=False))
if __name__=='__main__':run()
