"""Frozen policy gradient second moments. No optimizer or training updates."""
from grammar_variance_trace import *
from dpp_reward import credit
model=load9()
schema=json.loads((root/'schema.json').read_bytes())
vocab=schema['vocab']
a=np.load(d/'scores.npz')
traces=sum([json.load(gzip.open(d/f'{j}.gz')) for j in range(4)],[])
q=a['q'];nodes=a['nodes'];feat=a['features'].astype(float)
N=len(q);B=16
cost=lambda n:.125*np.maximum(0,np.log2(np.maximum(1,n)/32))
# Freeze the center using original training images, independent of evaluation draws.
base=torch.load('spatial/global.pt',weights_only=True)[0].cpu().numpy()[:,768:]
center=base[np.load('ballot.npz')['fold']!=0].mean(0)*math.sqrt(2)
# Fixed gain scale avoids batchwise normalization.
reward=np.zeros((N,2));adv=reward.copy()
for j in range(0,N,B):
    i=np.arange(j,j+B)
    reward[i,0]=q[i]
    adv[i,0]=(q[i]-q[i].mean())*B/(B-1)
    reward[i,1],adv[i,1],*_=credit(q[i],feat[i],nodes[i],scale=4.,center=center)
def replay(i):
    acts,nums,allowed=zip(*traces[i])
    t=torch.tensor([1,*acts],device='cuda')
    u=torch.tensor([0.,*nums],device='cuda')
    # Ignore forced tokens in the loss, keep them as inputs.
    choice=np.array([len(r)!=1 for r in allowed])
    ix=np.flatnonzero(choice)
    with torch.autocast('cuda',dtype=torch.bfloat16):
        h=model.hidden(t[None,:-1],u[None,:-1])[0,ix]
        numeric=t[ix+1]==2
        lp=torch.empty(len(ix),device='cuda')
        if numeric.any():lp[numeric]=numeric_log('mixture',model.readout(h[numeric]),u[ix+1][numeric])
        mask=np.zeros((len(ix),len(vocab)),bool)
        for k,j in enumerate(ix):mask[k,allowed[j]]=True
        logits=model.scores(h[~numeric]).masked_fill(~torch.from_numpy(mask).cuda()[~numeric],-torch.inf)
        lp[~numeric]=logits.log_softmax(-1).gather(1,t[ix+1][~numeric,None]).flatten()
    assert lp.isfinite().all()
    op=np.array([vocab[k].startswith('op/') for k in acts],int)
    assert op.sum()==nodes[i]
    past=(op.cumsum()-op)[ix]
    # Every covariate is observable before the next action.
    progress=np.log1p(past)/4
    features=np.c_[np.ones(len(ix)),progress,progress**2,numeric.cpu().numpy(),past>=32,past>=64]
    return lp,h.detach().float(),features,cost(past)
# Ridge predictions from fixed random projections of prefix states; balance by graph.
torch.manual_seed(567)
P=torch.randn(384,32,device='cuda')/math.sqrt(384)
X=[];XX=[];XY=[]
with torch.no_grad():
    for i in range(N):
        lp,h,F0,c=replay(i)
        x=np.c_[F0,(h@P).cpu().numpy()*.1]
        X.append(x)
        XX.append(x.T@x/len(x))
        XY.append(x.mean(0)[:,None]*adv[i])
XX=np.array(XX);XY=np.array(XY)
# Full gradient inner products of candidate control variates per draw.
for b in range(N//B):
    path=d/f'fixed{b}.npz'
    if path.exists():continue
    train=np.arange(N)//B!=b
    theta=np.linalg.solve(XX[train].sum(0)+np.diag([0]+[2]*37),XY[train].sum(0))
    gram=[];errors=[]
    for i in range(b*B,(b+1)*B):
        lp,h,features,c=replay(i)
        pred=X[i]@theta
        errors.append(((adv[i]-pred)**2).mean(0))
        # Columns: constant, progress, numeric indicator, thresholds, incurred cost, two critics
        Z=np.c_[features[:,[0,1,3,4,5]],c,pred]
        gradients=[]
        for k,col in enumerate(Z.T):
            model.zero_grad(set_to_none=True)
            (lp*torch.as_tensor(col,device='cuda',dtype=torch.float32)).sum().backward(retain_graph=k+1<len(Z.T))
            gradients.append(torch.cat([(p.grad if p.grad is not None else torch.zeros_like(p)).flatten() for p in model.parameters()]))
        G=torch.stack(gradients)
        gram.append((G@G.T).cpu().numpy())
        del G,gradients
    assert np.isfinite(gram).all()
    np.savez(path,gram=gram,errors=errors,adv=adv,reward=reward)
    print(b,time.ctime())
