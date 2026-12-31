"""One previous batch of C12 keeper loads. History is fixed during a policy update."""
from grammar_mmd import tips_features,kernel
import numpy as np
import torch
LEVEL=1.0242344052683368

def credit(T,q,y,w,history):
    p=q[:,None]
    a=600*T**12*np.sqrt(-np.expm1(-p/.2)*(p+.02)/(p+y+.04))
    total=a.sum(0)
    if history is None:
        return np.zeros(len(q)),np.zeros(len(q)),total,0.
    c=LEVEL/np.median(history)
    assert np.isfinite(c) and c>0
    r=(-np.expm1(-c*a)*np.exp(-c*(history+np.maximum(0,total-a))))@w
    assert np.isfinite(r).all() and r.std()>0
    return r,(r-r.mean())/r.std(),total,float(c)

class Coverage:
    def __init__(self,path):
        z=np.load(path)
        self.y=torch.tensor(z['y'],device='cuda',dtype=torch.float32)
        self.q,self.w,self.scale=z['q'],z['w'],float(z['scale'])
        assert len(self.y)==len(self.q)==len(self.w)==2513 and np.isclose(self.w.sum(),1.)
        self.history=None
    def compute(self,q,emb,folder):
        x=tips_features(torch.tensor(emb,device='cuda'))
        T=kernel(x,self.y,self.scale).cpu().double().numpy()
        r,v,h,c=credit(T,q,self.q,self.w,self.history)
        np.save(folder/'load.npy',h)
        return r,v,c
