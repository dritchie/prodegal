"""Run in keeper12088 after sending grammar_active/labels.npz and resized inputs."""
from grammar_spatial_fit import *
from grammar_patches import mid,tips,sig
import zipfile,io
from PIL import Image
d=Path('active1')
a=np.load('grammar_active/labels.npz')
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
x=torch.cat([old,new]).cuda().double()
labels=np.r_[y,a['y']]
src=a['source']
tr=np.flatnonzero(f!=0)
test=np.flatnonzero(src=='test')+len(y)
valid=np.flatnonzero(f==0)
target=np.r_[test,valid]
groups={k:np.flatnonzero(src==k)+len(y) for k in ('neighbor','disagree','high','random')}
active=np.concatenate([groups[k] for k in ('neighbor','disagree','high')])
allnew=np.r_[active,groups['random']]
fam=np.r_[a['oldfam'],a['fam']]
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
w0=np.load(R/'layers.npz')['weights'][2]
scores={'Original':predict(w0)}
np.testing.assert_allclose(scores['Original'][len(test):],np.load(R/'layers.npz')['s'][2,valid],atol=.0002)
# Preserve both evaluation sets. Also report the subset with no training topology match.
for k,extra in [('Random',groups['random']),('Targeted',active),('Combined',allnew)]:
    w=fit(np.r_[tr,extra])
    scores[k]=predict(w)
    save(d/f'head-{k}.npz',w=w)
for k,ix in [*groups.items(),('targeted',active)]:
    n=min(800,len(ix))
    scores[k]=np.stack([predict(fit(np.r_[tr,np.random.default_rng(seed).choice(ix,n,replace=False)])) for seed in range(12 if len(ix)>n else 1)])
print('done',time.ctime())
save(d/'results.npz',**scores,target=target,unseen=~np.isin(fam[target],fam[np.r_[tr,allnew]]),
     support=labels[tr][(x[target,:1536]@x[tr,:1536].T).topk(25).indices.cpu().numpy()].sum(1))
