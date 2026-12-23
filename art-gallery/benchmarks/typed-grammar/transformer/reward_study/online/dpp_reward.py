"""Batch-level DPP credit with an action-independent control variate."""
import numpy as np

def credit(q,x,nodes,scale,weight=.125,center=None,beta=.4,floor=.7):
    x=np.array(x,np.float64,copy=True)
    x/=np.linalg.norm(x,axis=1,keepdims=True)
    if center is None:
        ridge=1.
        w=np.sqrt(np.asarray(q)/.1)
    else:
        x-=center
        x/=np.linalg.norm(x,axis=1,keepdims=True)
        # D(I-G²)D = (1-floor) I, D²G² = exp(u) - (1-floor).
        ridge=1.-floor
        w=np.sqrt(np.expm1(beta*np.log1p(np.asarray(q)/.1))+floor)
    mat=ridge*np.eye(len(w))+(x@x.T)*w[:,None]*w
    inv=np.linalg.inv(mat)
    diag=inv.diagonal()
    gain=-np.log(diag)
    cost=weight*np.maximum(0,np.log2(np.asarray(nodes)/32))
    reward=gain*scale-cost
    # Row i gives the inverse diagonal of the collection without i.
    # All other credits must be recomputed on that smaller set.
    loo=diag[None,:]-inv**2/diag[:,None]
    np.fill_diagonal(loo,1)
    baseline=(-np.log(loo).sum(1)*scale-(cost.sum()-cost))/(len(w)-1)
    return reward,reward-baseline,gain,cost,float(np.linalg.slogdet(mat)[1]/len(w))
