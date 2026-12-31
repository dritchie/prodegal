"""Within-batch TIPS nearest-neighbor penalty and smooth saturation above 50%."""
import numpy as np
from grammar_mmd import kernel,tips_features
import torch
SCALE=0.0675492935614905
WEIGHT=2.
def credit(q,K):
    assert K.shape==(len(q),len(q)) and len(q)>1
    k=K.copy()
    np.fill_diagonal(k,-np.inf)
    similarity=k.max(1)
    quality=np.where(q<=.5,1.8*q,1-.1*np.exp(-18*(q-.5)))
    r=quality-WEIGHT*similarity
    v=(r-r.mean())/(r.std()+1e-8)
    assert np.isfinite(v).all()
    return r,v,dict(saturated=float(quality.mean()),nearest=float(similarity.mean()),
                    nnPenalty=float(-WEIGHT*similarity.mean()),creditStd=float(r.std()))
def compute(q,features):
    x=tips_features(torch.as_tensor(features,device='cuda'))
    return credit(q,kernel(x,x,SCALE).cpu().double().numpy())
