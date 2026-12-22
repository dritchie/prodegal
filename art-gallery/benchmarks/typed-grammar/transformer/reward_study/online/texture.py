"""Rollout-resolution descriptors. Never part of the policy reward."""
import numpy as np

def texture(rgb):
    if np.shape(rgb)==(384,384,3):
        rgb=np.asarray(rgb).reshape(192,2,192,2,3).mean((1,3))
    y=(np.asarray(rgb,dtype=float)/255)@np.array([.2126,.7152,.0722])
    rms=y.reshape(12,16,12,16).std((1,3)).ravel()
    spread=rms.sum()**2/(144*(rms@rms)) if rms.max()>1e-6 else 0.
    return np.array([(rms>.05).mean(),spread,y.std()])

def attribution(pools):
    # A single regression fitted to epoch 10, with every pool rescored
    # by the same checkpoint head. No later samples enter its coefficients.
    arrays={k:np.array([[r[t] for t in ('active','spread','contrast','score')] for r in rows]) for k,rows in pools.items()}
    ref=arrays[0]
    slopes=np.linalg.lstsq((ref-ref.mean(0))[:,:3],ref[:,3]-ref[:,3].mean(),rcond=None)[0]
    result={}
    for k,x in arrays.items():
        change=x.mean(0)-ref.mean(0)
        predicted=change[:3]@slopes
        result[str(k)]=dict(spread=float(x[:,1].mean()),active=float(x[:,0].mean()),
            change=float(change[3]),texture=float(predicted),residual=float(change[3]-predicted))
    return result
