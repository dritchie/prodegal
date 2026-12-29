"""Offline gradient replay, run with OPENBLAS_NUM_THREADS=1."""
from pathlib import Path
import json,numpy as np
d=Path('keeper-estimator');root=Path('../../../../../dist/graph-training/rloo/keeper-e10')
out=root/d;out.mkdir(exist_ok=True)
rng=np.random.default_rng(402)
B=128;R=4096;scale=6.649957704612491
def read(p):return json.loads(p.read_text())
def load(name):return {k:v.astype(float) for k,v in np.load(d/(name+'.npz')).items()}
def center(v):return (v-v.mean(-1,keepdims=True))*B/(B-1)
def mag(x):return np.sqrt((x*x).sum(-1))
def rms(x):return np.sqrt(np.mean(x*x))
def dot(x,y):return (x*y).sum(-1)
def factor(G):
 s,u=np.linalg.eigh((G+G.T)/2)
 return u*np.sqrt(s.clip(0))
a=load('g0');k=load('kernel');K=k['K'];w=k['w'];w/=w.sum()
assert np.allclose(a['q'],np.load('keeper-mmd/meta.npz')['q'])
T=k['T'];t=T@w
q=a['q'];n=len(q);F=factor(a['G'])
u=.4*np.log(3.5)*np.expm1(-q/.125)/np.expm1(-2.)
node=.125*np.maximum(0,np.log2(a['nodes']/32))
ix=rng.integers(n,size=(R,B))
def grad(adv):
 v=np.zeros((R,n))
 np.add.at(v,(np.arange(R)[:,None],ix),adv/B)
 return v@F
def peers():
 for i in range(0,R,64):
    j=ix[i:i+64]
    v=K[j[:,:,None],j[:,None,:]]
    yield (v.sum(2)-np.diagonal(v,axis1=1,axis2=2))/(B-1)
p=np.concatenate(list(peers()))
# Each pair containing i disappears in the baseline excluding i.
peeradv=(p-p.mean(1,keepdims=True))*B/(B-2)
fixed=center(t[ix])
sample=np.stack([T[j][:,rng.choice(len(w),128,p=w)].mean(1) for j in ix])
u0=scale*center(u[ix])-center(node[ix])
rows=[]
import sys
raw='--raw' in sys.argv
if raw:
 u=q*1.4330586194992065
 u0=scale*center(u[ix])-center(node[ix])
for lam in ([4,8,16,32] if raw else [0,1,2,4,8]):
 reward=scale*(u+2*lam*(t-K.mean(1)))-node
 truth=(reward-reward.mean())@F/n
 oracle=center(reward[ix]);ref=grad(oracle)
 for name,adv in [('Oracle',oracle),('Full target',u0+scale*2*lam*(fixed-peeradv)),('128 keepers',u0+scale*2*lam*(center(sample)-peeradv))]:
    if not lam and name!='Oracle':continue
    g=grad(adv)
    diff=g-ref
    rows.append([lam,name,rms(adv),rms(adv-oracle),np.mean(dot(g,ref)/mag(g)/mag(ref)),rms(g-g.mean(0))**2/rms(ref-ref.mean(0))**2,mag(diff.mean(0))/mag(truth),rms(diff)/rms(ref),rms(g-g.mean(0))**2/rms(truth)**2, np.mean(dot(g,truth)/dot(truth,truth))])
    print(lam,name,np.round(rows[-1][2:],4))
if raw:
 (root/'keeper-raw/gradients.json').write_text(json.dumps(rows))
 sys.exit()
a=load('g750');F=factor(a['G'])
dense=sum([read(d/f'dense{j}.json') for j in range(4)],[])
np.testing.assert_allclose(a['q'],[x['q'] for x in dense])
c=np.array([x['cost'] for x in dense])
A=a['adv'].copy()
groups=np.cumsum([0]+[len(read(d/f'dense{j}.json')) for j in range(4)])
def loo(v):return (v-v.mean())*len(v)/(len(v)-1)
for i,j in zip(groups,groups[1:]):A[i:j]+=loo(a['cost'][i:j])
print('audit',len(c),sum('rms'in r for r in dense),sum(r.get('failed',0) for r in dense),np.mean(c),np.std(c),np.std(A),np.std(a['cost']),np.mean(c>0.01))
stats=[]
for count,weight in [(32,.8),(32,1.6),(64,.8),(128,.4),(32,3.2),(128,.8)]:
 measures=[]
 for i,j in zip(groups,groups[1:]):
    n=j-i;f=F[i:j];v=A[i:j]@f/n
    mask=np.argsort(rng.random((1024,n)),axis=1)<min(n,count)
    shifts=mask*(-c)[i:j]*weight/.8
    delta=(shifts-shifts.mean(1,keepdims=True))@f/(n-1)
    expected=-loo(c[i:j])@f/n*weight/.8*min(1,count/n)
    measures.append([mag(expected)/mag(v),rms(delta-expected)*np.sqrt(f.shape[1])/mag(v),np.mean(dot(v+delta,v)/mag(v+delta)/mag(v)),np.mean(shifts.std(1)),np.mean((A[i:j]+(shifts-shifts.mean(1,keepdims=True))*n/(n-1))*A[i:j]<0)])
 stats.append([count,weight,*np.mean(measures,0)])
 print(count,weight,np.round(stats[-1][2:],4))
r=read(root/'prune9/run.json')['rows'][:750]
trend=[]
for i in range(0,750,250):
 z=r[i:i+250];s=lambda k:sum(x[k] for x in z)
 trend.append([i+250,s('probes'),s('invisible')/s('probes'),s('negligible')/s('probes'),s('pruneCost')/250,s('advShift')/250,s('auditSeconds')/250])
(out/'results.json').write_text(json.dumps(dict(rows=rows,stats=stats,trend=trend)))
