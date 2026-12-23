import unittest
import numpy as np
from keeper_dpp import add_one, marginal, norm, LAM
class DPPTest(unittest.TestCase):
    def test_matches_direct_difference(self):
        rng=np.random.default_rng(19)
        x=norm(rng.normal(size=(14,5)))
        x[1]=x[0]
        q=rng.uniform(.002,.9,len(x))
        k=x@x.T
        for power in (1,2):
            for j,s in enumerate(LAM):
                w=(q/.1)**(power/2)
                mat=np.eye(len(q))+s*w[:,None]*k*w
                v=np.linalg.slogdet(mat)[1]
                actual=marginal(k,q,s,power)
                for i in range(len(q)):
                    ix=np.arange(len(q))!=i
                    expected=v-np.linalg.slogdet(mat[ix][:,ix])[1]
                    self.assertAlmostEqual(actual[i],expected,places=9)
                    self.assertAlmostEqual(add_one(k[ix][:,ix],k[[i]][:,ix],q[ix],q[[i]],power)[0,j],expected,places=9)
    def test_duplicate(self):
        k=np.eye(3);q=np.full(3,.1)
        k[0,1]=k[1,0]=1
        r=marginal(k,q)
        self.assertAlmostEqual(r[0],np.log(1.5))
        self.assertAlmostEqual(r[2],np.log(2))
    def test_baseline_excludes_own_action(self):
        from dpp_reward import credit
        rng=np.random.default_rng(22)
        x=norm(rng.normal(size=(20,8)))
        q=rng.uniform(.001,.85,len(x))
        n=rng.integers(5,150,len(x))
        r,a,g,c,u=credit(q,x,n,7.2)
        np.testing.assert_allclose(g,marginal(x@x.T,q))
        for i in range(len(n)):
            m=np.arange(len(n))!=i
            self.assertAlmostEqual(r[i]-a[i],credit(q[m],x[m],n[m],7.2)[0].mean())
    def test_fixed_size_quality_separation(self):
        rng=np.random.default_rng(551)
        f=norm(rng.normal(size=(12,6)))
        f[2]=f[1]
        q=rng.uniform(0,1,len(f))
        beta=.4
        d=(1+q/.1)**(beta/2)
        for rho in (.5,.9,.99):
            kernel=(1-rho)*np.eye(len(f))+rho*(f@f.T)
            L=d[:,None]*kernel*d
            for i in range(len(f)):
                ix=np.arange(len(f))!=i
                c=kernel[i,ix]
                gain=beta*np.log1p(q[i]/.1)+np.log1p(-c@np.linalg.solve(kernel[ix][:,ix],c))
                self.assertAlmostEqual(gain,np.linalg.slogdet(L)[1]-np.linalg.slogdet(L[ix][:,ix])[1],places=9)
