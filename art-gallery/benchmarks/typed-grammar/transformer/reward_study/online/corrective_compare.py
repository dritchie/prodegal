"""Paired fits on the predeclared corrective split. No production writes."""
import head_comparison1250 as bm
from corrective_results import evaluate
from corrective import d,out,read,roots,X,G,Y,W
from tiers import parse_tiers
import numpy as np,json
v=read(d/'votes.json')
report=evaluate(v)
plan=read(d/'plan.json')
z=np.load(d/'full_features.npz')
g,y,w,_=parse_tiers(v,read(out/'groups.json'),'prodegal-online-round-corrective1250-tiers-v1')
reserved=np.array([p['reserved'] for p in plan])
old=~np.isin(roots,read(d/'reserved.json'))
test=reserved[g[:,0,0]//4]
assert test.sum()==10 and (~test).sum()==30 and old.sum()==263
N=len(X)
bm.G=np.concatenate([G,g+N]);bm.A,bm.B=bm.G.transpose(2,0,1)
bm.Y=np.vstack([Y,y]);bm.W=np.vstack([W,w]);bm.n=N+len(z['x'])
bm.masks=[np.r_[old,np.zeros(len(g),bool)],np.r_[old,~test]]
bm_rows=[]
for pair,(p,r) in enumerate(zip(plan,v['votes'])):
    bm_rows.append(dict(held=p['reserved'],images=r['images'],kinds=[t['kind'] for t in p['items']],tiers=r['tiers'],kept=[t['image'] for t in r['keepers'] if t['keep']]))
def stats(m,y,w):
    return dict(hits=int(((m>0)&(y==1)).sum()),strict=int((y==1).sum()),loss=float(np.average(np.logaddexp(0,m)-m*y,weights=w)))
results={}
def add(name,ss):
    result=[]
    for s in ss:
        m=s[bm.A]-s[bm.B]
        r=dict(earlier=stats(m[:len(G)][~old],Y[~old],W[~old]),scores=s[N:].reshape(40,4).tolist())
        for label,mask in [('evaluation',test),('development',~test)]:
            sub=stats(m[len(G):][mask],y[mask],w[mask])
            gaps=[]
            for i,row in enumerate(bm_rows):
                if row['held']!=(label=='evaluation'):continue
                j=row['kinds'].index('keeper')
                for k,kind in enumerate(row['kinds']):
                    if kind=='high':
                        gaps.append([row['tiers'][k]-row['tiers'][j],s[N+4*i+j]-s[N+4*i+k]])
            t,p=np.array(gaps).T
            sub.update(correct=int((t*p>0).sum()),margin=float(p.mean()),favored=int((p>0).sum()),gaps=p.tolist(),
                directLoss=float((np.logaddexp(0,p)-(.5+.5*np.sign(t))*p).mean()))
            r[label]=sub
        result.append(r)
    results[name]=result
    print(name,[(r['evaluation']['correct'],round(r['evaluation']['loss'],3),round(r['earlier']['loss'],3)) for r in result],flush=True)
def linear(name,x,regs):
    for reg,s in zip(regs,bm.linpath(x,regs)):add(f'{name} {reg}',s)
tips=np.vstack([X,z['x']])
regs=[.125,.025,.005,.001]
linear('TIPS',tips,regs)
for label in ['evaluation','development']:
    assert np.allclose(np.array(report[label]['pairs'])[:,2:].T,[r[label]['gaps'] for r in results['TIPS 0.125']],atol=.0001)
for kind in ['MLP','Quadratic']:
    steps=[10,25,50,100,200]
    preds=np.mean([np.stack([bm.neural(tips,mask,seed,kind,steps) for mask in bm.masks],1) for seed in [37,41,43]],0)
    for step,s in zip(steps,preds):add(f'{kind} {step}',s)
for factor in (3,10,30):
    orig=bm.W.copy()
    bm.W[len(G):]*=factor
    s=bm.linpath(tips,[.125])[0]
    bm.W=orig
    add(f'Weight ×{factor}',s)
for enc in ['SigLIP2','DINOv2']:
    for j,label in enumerate(['pooled','mean']):
        x=np.vstack([np.load(folder/'features.npz')[enc][:,j] for folder in (bm.D,d)]).astype(float)
        x/=np.linalg.norm(x,axis=1,keepdims=True)
        linear(enc+' '+label,x,regs[:3])
        if j==1:linear('TIPS + '+enc,np.hstack([tips,x])/np.sqrt(2),regs[:2])

# Assess the cost on unrelated ordinary sets. Every variant of each test
# family, including its new correction, leaves training in the same fold.
allroots=np.r_[roots,[read(d/'anchors.json')[plan[i]['anchor']]['group'] for i in g[:,0,0]//4]]
fold=np.random.default_rng(750).permutation(320)[allroots]%10
ordinary=old&bm.ordinary
control={}
for mult in [0,1,3,10,30]:
    pred=np.zeros_like(Y)
    initial=bm.W.copy()
    bm.W[len(G):]*=mult
    for i in range(10):
        mask=(bm.masks[int(mult>0)])&(fold!=i)
        held=ordinary&(fold[:len(G)]==i)
        assert not set(allroots[mask])&set(roots[held])
        u=bm.linear(tips,mask,.125,np.zeros(tips.shape[1]))
        pred[held]=(X[G[held,:,0]]-X[G[held,:,1]])@u
    bm.W=initial
    control[mult]=stats(pred[ordinary],Y[ordinary],W[ordinary])
print(control)
(out/'results.json').write_text(json.dumps(dict(models=results,rows=bm_rows,control=control),allow_nan=False))
