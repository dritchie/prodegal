import unittest
import numpy as np
from keeper_losses import focal,correct,sigmoid

class LossTests(unittest.TestCase):
    def test_derivative(self):
        s=np.linspace(-8,8,41)
        for y in (0,1):
            diff=(focal(s+1e-5,y)[0]-focal(s-1e-5,y)[0])/2e-5
            np.testing.assert_allclose(diff,focal(s,y)[1],atol=1e-9)

    def test_corrections(self):
        s=np.linspace(-6,6,41)
        p=sigmoid(correct(s,0))
        self.assertTrue(np.all(np.diff(p)>0))
        np.testing.assert_allclose(p*focal(s,1)[1]+(1-p)*focal(s,0)[1],0,atol=1e-14)
        np.testing.assert_allclose(correct(s+np.log(22),22),s,atol=1e-14)
