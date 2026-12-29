"""Fixed epoch-9 visual diagnostics. Never used to compute advantages."""
import numpy as np

def unit(x):
    return x / np.maximum(np.linalg.norm(x,axis=1,keepdims=True),1e-12)

def build(root,path):
    ref=unit(np.concatenate([np.load(root/f'eval{i}/features.npz')['x'] for i in range(4)]).astype('f'))
    centers=ref[np.random.default_rng(925).choice(len(ref),48,replace=False)]
    for _ in range(40):
        groups=(ref@centers.T).argmax(1)
        sums=np.zeros_like(centers)
        np.add.at(sums,groups,ref)
        centers=unit(sums)
    sim=ref@ref.T
    np.fill_diagonal(sim,-np.inf)
    radius=np.partition(sim,-4,axis=1)[:,-4]
    np.savez(path,ref=ref,centers=centers,radius=radius)

class Breadth:
    def __init__(self,path):
        with np.load(path) as z:
            self.ref,self.centers,self.radius=map(z.__getitem__,('ref','centers','radius'))

    def measure(self,x,q):
        if len(q)<120:return {}
        x=unit(np.asarray(x[:120],dtype='f'))
        groups=(x@self.centers.T).argmax(1)
        sim=x@self.ref.T
        result={}
        for prefix,idx in [('',np.arange(120)),('top_',np.argsort(q[:120])[-32:])]:
            counts=np.bincount(groups[idx])
            p=counts[counts>0]/len(idx)
            result[prefix+'occupied']=len(p)
            result[prefix+'effective']=float(np.exp(-p@np.log(p)))
            result[prefix+'coverage']=float(np.mean(sim[idx].max(0)>=self.radius))
        return result

if __name__=='__main__':
    from pathlib import Path
    build(Path('grammar_pilot250/initial'),'grammar_sat9/reference.npz')
