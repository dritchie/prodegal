import unittest
import numpy as np
from prior_objective import WEIGHTS, weighted_variety, utility
from style_metrics import metrics

class PriorTests(unittest.TestCase):
    def test_uniform_matches_report(self):
        rng=np.random.default_rng(5)
        rows=[]
        for i in range(32):
            v=rng.normal(size=7)
            rows.append(dict(artclip=58,nodes=3,flow=False,style=str(i%3),
                e=v/np.linalg.norm(v),h=rng.dirichlet(np.ones(8)),
                g={'node:ridge':i+1,'node:curl':32-i}))
        actual=weighted_variety(rows)(np.full((1,32),1/32))
        for key,value in actual.items():
            self.assertAlmostEqual(value[0],metrics(rows)[key])

    def test_tradeoff(self):
        r=dict.fromkeys(WEIGHTS,1.)
        self.assertEqual(utility(0,2,r),-2)
        for key in WEIGHTS:
            self.assertLess(utility(.01,1,{**r,key:.96}),utility(0,1,r))
