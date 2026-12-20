import unittest
import numpy as np
from texture import texture,attribution

class Texture(unittest.TestCase):
    def test_blank(self):
        np.testing.assert_array_equal(texture(np.zeros((192,192,3))),0)
    def test_attribution(self):
        def row(x):
            return dict(active=x,contrast=.1,spread=.6,score=2*x+.3)
        r=attribution({0:[row(0),row(.5)],250:[row(.75)]})['250']
        self.assertAlmostEqual(r['texture'],1.)
        self.assertAlmostEqual(r['residual'],0.)
if __name__=='__main__':unittest.main()
