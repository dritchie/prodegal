"""Frozen Floor keeper head for rollout and evaluation."""
import numpy as np

def probabilities(features,head):
    x=features.astype(float)-head['center']
    gate_input=np.c_[x@head['basis'],np.ones(len(x))]*.15
    linear_input=np.c_[x,np.full(len(x),.1)]
    scores=[]
    for w,a in zip(head['w'],head['a'],strict=True):
        logits=gate_input@a[0]
        routes=np.exp(logits-logits.max(1,keepdims=True))
        routes/=routes.sum(1,keepdims=True)
        scores.append(linear_input@w+((gate_input@a[1])*routes).sum(1))
    return np.exp(-np.logaddexp(0,-np.mean(scores,axis=0)))

def verified_head(folder):
    model=dict(np.load(folder/'head.npz'))
    check=np.load(folder/'check.npz')
    np.testing.assert_allclose(probabilities(check['x'],model),check['p'],atol=1e-9,rtol=1e-8)
    print('Verified Floor 1750 MoE',len(check['p']),flush=True)
    return model
