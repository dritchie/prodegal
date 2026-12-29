"""TIPS kernel mean matching. Fixed empirical keeper target, unbiased generated pairs."""
import numpy as np
import torch
from torch.nn.functional import normalize
LAMBDA=11.2
def tips_features(emb):
    z=emb.reshape(len(emb),5,2,768)[:,:,0].reshape(len(emb),-1)
    return normalize(z,dim=1)
def kernel(x,y,scale):
    d=(1-x@y.T).clamp_min(0)/scale
    return sum(torch.exp(-s*d) for s in (.5,2,8))/3
def credit(q,K,t,constant):
    n=len(q)
    assert n>=3
    peer=(K.sum(1)-K.diagonal())/(n-1)
    mmd=peer-2*t+constant
    reward=q-LAMBDA*mmd
    # Omit i from both slots of the generated pair and from the baseline.
    a=q+2*LAMBDA*t
    adv=(a-a.mean())*n/(n-1)-2*LAMBDA*(peer-peer.mean())*n/(n-2)
    return reward,adv,float(mmd.mean())
class Target:
    def __init__(self,path):
        z=np.load(path)
        self.scale=float(z['scale']);self.constant=float(z['constant'])
        self.y=torch.tensor(z['y'],device='cuda')
        self.w=torch.tensor(z['w'],device='cuda')
    def compute(self,q,emb):
        x=tips_features(torch.tensor(emb,device='cuda'))
        K=kernel(x,x,self.scale).cpu().double().numpy()
        t=(kernel(x,self.y,self.scale)@self.w).cpu().double().numpy()
        return credit(q,K,t,self.constant)
