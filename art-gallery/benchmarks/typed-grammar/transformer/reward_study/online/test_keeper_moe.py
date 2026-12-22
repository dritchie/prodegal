import unittest
import numpy as np
from keeper_moe import objective,parts

class MixtureTest(unittest.TestCase):
    def test_gradient(self):
        rng=np.random.default_rng(715)
        x=rng.normal(size=(30,5))
        z=rng.normal(size=(30,4))
        y=rng.integers(0,2,30)
        u=rng.normal(size=5+2*4*2)
        def fg(u):return objective(u,x,z,y,2,.1,.01)
        for _ in range(5):
            h=rng.normal(size=len(u))
            self.assertAlmostEqual((fg(u+1e-6*h)[0]-fg(u-1e-6*h)[0])/2e-6,fg(u)[1]@h,places=6)

    def test_routes(self):
        rng=np.random.default_rng(716)
        z=rng.normal(size=(20,3))
        a=rng.normal(size=(2,3,4))
        p,e,m=parts(z,a)
        np.testing.assert_allclose(p.sum(1),1)
        np.testing.assert_allclose(m,parts(z,a[:,:,::-1])[2])
