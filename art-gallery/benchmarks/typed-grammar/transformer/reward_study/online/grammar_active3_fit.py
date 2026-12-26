"""Run in keeper12088 after sending grammar_active3/labels.npz and resized inputs."""
from grammar_spatial_fit import *
from grammar_patches import mid,tips,sig
import zipfile,io
from PIL import Image
d=Path('active3')
a=np.load('grammar_active3/labels.npz')
@torch.inference_mode()
def extract(j):
    path=d/f'features{j}.npz'
    ix=a['ids'][j*256:(j+1)*256]
    if not path.exists():
        file=d/f'{j:03}.zip'
        while not file.exists():time.sleep(2)
        parts=[]
        with zipfile.ZipFile(file) as z:
            for size in (448,224):
                rows=[]
                for i in range(0,len(ix),12):
                    batch=np.stack([np.asarray(Image.open(io.BytesIO(z.read(f'{size}/{k}'))).convert('RGB')) for k in ix[i:i+12]])
                    u=torch.from_numpy(batch).cuda().float().permute(0,3,1,2)/255
                    mid.clear()
                    v=tips(u)[2] if size==448 else sig(u*2-1).last_hidden_state
                    assert len(mid)==4
                    rows.append(torch.stack([F.normalize(v.mean(1),dim=1),*mid],1))
                parts.append(torch.cat(rows))
        result=torch.cat(parts,2).flatten(1)/math.sqrt(2)/math.sqrt(5)
        save(path,x=result.cpu().numpy(),ids=ix)
        print(j,time.ctime())
    r=np.load(path)
    np.testing.assert_array_equal(r['ids'],ix)
    return torch.from_numpy(r['x'])
new=torch.cat([extract(j) for j in range(20)])
old=torch.cat(torch.load(R/'global.pt',weights_only=True)[:5],1)/math.sqrt(5)
def previous(folder,label):
    blocks=[np.load(f'{folder}/features{j}.npz') for j in range(20)]
    np.testing.assert_array_equal(np.concatenate([b['ids'] for b in blocks]),label['ids'])
    return torch.from_numpy(np.concatenate([b['x'] for b in blocks]))
p1=np.load('grammar_active/labels.npz')
p2=np.load('grammar_active2/labels.npz')
x=torch.cat([old,previous('active1',p1),previous('active2',p2),new]).cuda().double()
base=len(y)+10000
labels=np.r_[y,p1['y'],p2['y'],a['y']]
fam=np.r_[a['oldfam'],p1['fam'],p2['fam'],a['fam']]
tr=np.r_[np.flatnonzero(f!=0),len(y)+np.flatnonzero(p1['source']!='test'),len(y)+5000+np.flatnonzero(p2['source']!='test')]
target=np.r_[base+np.flatnonzero(a['source']=='test'),np.load('active2/results.npz')['target']]
groups={k:np.flatnonzero(a['source']==k)+base for k in ('neighbor','disagree','high','random')}
active=np.concatenate([groups[k] for k in ('neighbor','disagree','high')])
allnew=np.r_[active,groups['random']]
assert len(tr)==17725 and labels[tr].sum()==1872 and len(allnew)==4000
def fit(ix):
    assert not np.intersect1d(ix,target).size
    h=x[ix];c=h.mean(0);h-=c
    t=torch.from_numpy(labels[ix]).cuda()
    def objective(u):
        w=torch.from_numpy(u).cuda()
        logit=h@w[:-1]+.1*w[-1]
        err=logit.sigmoid()-t
        loss=F.binary_cross_entropy_with_logits(logit,t,reduction='sum')+.025*(w[:-1]@w[:-1])
        grad=torch.cat((h.T@err+.05*w[:-1],(.1*err.sum()).view(1)))
        return loss.item(),grad.cpu().numpy()
    u=minimize(objective,np.zeros(h.shape[1]+1))
    return np.r_[u[:-1],.1*u[-1]-c.cpu().numpy()@u[:-1]]
def predict(w):
    u=torch.from_numpy(w).cuda()
    return (x[target]@u[:-1]+u[-1]).cpu().numpy()
w0=np.load('active2/head-Combined.npz')['w']
scores={'Original':predict(w0),'Initial':predict(np.load(R/'layers.npz')['weights'][2])}
np.testing.assert_allclose(scores['Original'][1000:],np.load('active2/results.npz')['Combined'],atol=.0002)
def experts(path):
    model=np.load(path)
    np.testing.assert_array_equal(model['config'],[4,1,.01])
    h=x[target]-torch.from_numpy(model['center']).cuda()
    one=h.new_ones(len(h),1)
    xx=torch.cat([h,.1*one],1)
    z=torch.cat([h@torch.from_numpy(model['basis']).cuda(),one],1)*.15
    n=xx.shape[1]
    logits=[]
    for u in torch.from_numpy(model['params']).cuda():
        gate,e=u[n:].reshape(2,17,4)
        logits.append((xx@u[:n]+((z@gate).softmax(1)*(z@e)).sum(1)).cpu().numpy())
    return np.mean(logits,axis=0)
scores['Old MoE']=experts('capacity2/combo_moe10-0.npz')
np.testing.assert_allclose(scores['Old MoE'][1000:],np.load('capacity2/combo_moe10-0.npz')['s'].mean(0),atol=.00002)
save(d/'before.npz',**scores,target=target)
print('Frozen predictions saved',time.ctime())
for k,extra in [('Random',groups['random']),('Targeted',active),('Combined',allnew)]:
    w=fit(np.r_[tr,extra])
    scores[k]=predict(w)
    save(d/f'head-{k}.npz',w=w)
tr=np.sort(np.r_[tr,allnew])
assert len(tr)==21725 and labels[tr].sum()==2513
y=labels
for j in [0]:
    te=target
    c=x[tr].mean(0)

    h=x[tr]-c
    v=torch.from_numpy(np.random.default_rng(502).normal(size=(h.shape[1],32))).cuda()
    for _ in range(6):v=torch.linalg.qr(h.T@(h@v))[0]
    z=h@v
    val,vec=torch.linalg.eigh(z.T@z/len(h))
    v=v@vec[:,-16:]/val[-16:].sqrt()
    def design(h):
        one=h.new_ones(len(h),1)
        return torch.cat([h,.1*one],1),torch.cat([h@v,one],1)*.15
    xx,z=design(h);xt,zt=design(x[te]-c)
    t=torch.from_numpy(y[tr]).cuda().double()
    n=xx.shape[1]
    def parts(z,u):
        a=u[n:].reshape(2,17,-1)
        p=(z@a[0]).softmax(1)
        e=z@a[1]
        return a,p,e,(p*e).sum(1)
    def fg(u):
        u=torch.from_numpy(u).cuda()
        w=u[:n]
        s=xx@w
        if len(u)>n:
            a,p,e,m=parts(z,u)
            s+=m
        loss=F.binary_cross_entropy_with_logits(s,t,reduction='sum')+.025*(w[:-1]@w[:-1])
        err=s.sigmoid()-t
        grad=xx.T@err
        grad[:-1]+=.05*w[:-1]
        if len(u)>n:
            d=err[:,None]*p
            ga=torch.stack([z.T@(d*(e-m[:,None])),z.T@d])+price*a
            loss+=.5*(price*a*a).sum()
            grad=torch.cat([grad,ga.flatten()])
        return loss.item(),grad.cpu().numpy()
    w=minimize(fg,np.zeros(n))
    pred=(xt@torch.from_numpy(w).cuda()).cpu().numpy()
    if not j:np.testing.assert_allclose(pred,scores["Combined"],atol=.0002)
    save(d/f"linear-{j}.npz",s=pred,ix=te,y=y[te],uniform=te<12088)
    for i,(k,r,g) in enumerate((k,r,g) for g in (1.,.01) for k in (2,4) for r in (.1,1.,10.)):
        if i!=10:continue
        path=d/f'combo_moe{i}-{j}.npz'
        if path.exists():continue
        price=x.new_tensor([g,r])[:,None,None]
        expert_scores=[];routes=[];params=[]
        for seed in (123,456,789):
            a=np.random.default_rng(seed).normal(0,.4,(2,17,k))
            a[1]=0
            u=minimize(fg,np.r_[w,a.ravel()],max_iter=4000)
            params.append(u)
            u=torch.from_numpy(u).cuda()
            _,p,_,m=parts(zt,u)
            expert_scores.append((xt@u[:n]+m).cpu().numpy())
            routes.append(p.std(0,correction=0).mean().item())
        extra=dict(center=c.cpu().numpy(),basis=v.cpu().numpy(),params=params) if j==0 else {}
        save(path,s=expert_scores,routing=routes,config=[k,r,g],**extra)
scores['New MoE']=experts(d/'combo_moe10-0.npz')
tr0=np.flatnonzero(f!=0)
save(d/'results.npz',**scores,target=target,unseen=~np.isin(fam[target],fam[tr]),
     support=labels[tr0][(x[target,:1536]@x[tr0,:1536].T).topk(25).indices.cpu().numpy()].sum(1))
print('done',time.ctime())
