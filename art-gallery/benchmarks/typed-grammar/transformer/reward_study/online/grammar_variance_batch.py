"""Full parameter-gradient sums, evaluated on intact groups of 16."""
from grammar_variance import *
grams=np.concatenate([np.load(d/f'fixed{b}.npz')['gram'] for b in range(N//B)]).astype(float)
methods=['raw','loo','mean','weighted','progress','critic','incurred']
def weights(b,j):
    train=np.arange(N)//B!=b
    v=adv[:,j]
    z=np.zeros((B,len(methods),8))
    z[:,:,0]=v[~train,None]
    z[:,0,0]=reward[~train,j]
    z[:,2,0]=reward[~train,j]-reward[train,j].mean()
    for slot,n in [(3,1),(4,5)]:
        M=grams[train,:n,:n].sum(0)
        w=np.linalg.solve(M+.001*M[0,0]*np.eye(n),reward[train,j]@grams[train,0,:n])
        z[:,slot,0]=reward[~train,j]
        z[:,slot,:n]-=w
    z[:,5,6+j]=-1
    if j==1:z[:,6,5]=1
    return z
for b in range(N//B):
    path=d/f'batch{b}.npz'
    if path.exists():continue
    train=np.arange(N)//B!=b
    theta=np.linalg.solve(XX[train].sum(0)+np.diag([0]+[2]*37),XY[train].sum(0))
    W=np.stack([weights(b,j) for j in (0,1)],1)
    per=np.einsum('brmi,bij,brmj->brm',W,grams[~train],W)
    sums=torch.zeros(2*len(methods),sum(p.numel() for p in model.parameters()),device='cuda')
    for k,i in enumerate(np.flatnonzero(~train)):
        lp,h,features,c=replay(i)
        Z=np.c_[features[:,[0,1,3,4,5]],c,X[i]@theta]
        gs=[]
        for l,col in enumerate(Z.T):
            model.zero_grad(set_to_none=True)
            (lp*torch.tensor(col,dtype=torch.float32,device='cuda')).sum().backward(retain_graph=l+1<len(Z.T))
            gs.append(torch.cat([(p.grad if p.grad is not None else torch.zeros_like(p)).flatten() for p in model.parameters()]))
        G=torch.stack(gs)
        sums.addmm_(torch.tensor(W[k].reshape(-1,8),device='cuda',dtype=torch.float32),G)
        del gs,G
    norm=sums.square().sum(1).reshape(2,-1).cpu().numpy()
    np.savez(path,per=per,norm=norm,methods=methods)
    print('batch',b,time.ctime())
