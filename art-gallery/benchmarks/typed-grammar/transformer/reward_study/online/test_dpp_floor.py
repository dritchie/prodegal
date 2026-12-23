import unittest
import numpy as np
from dpp_reward import credit
from dpp_coupling import terms,coverage

class Floor(unittest.TestCase):
    def test_replay(self):
        rng=np.random.default_rng(13)
        x=rng.normal(size=(128,12))
        q=rng.random(len(x))
        n=rng.integers(4,120,len(x))
        c=rng.normal(size=12)*.1
        r,a,g,_,_=credit(q,x,n,8,center=c)
        z=x/np.linalg.norm(x,axis=1,keepdims=True)-c
        z/=np.linalg.norm(z,axis=1,keepdims=True)
        u,h,_=terms(q,.4,'Floor',.7)
        for i in range(len(x)):
            ix=np.delete(np.arange(len(x)),i)
            cov=coverage(ix,h,z@z.T,z[[i]]@z.T)
            self.assertAlmostEqual(g[i],u[i]+np.log1p(-h[i]*cov[0]))
            self.assertAlmostEqual(r[i]-a[i],credit(q[ix],x[ix],n[ix],8,center=c)[0].mean())
