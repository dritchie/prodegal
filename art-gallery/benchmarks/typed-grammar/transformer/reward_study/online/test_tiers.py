import unittest
import numpy as np
from tiers import parse_tiers,fit_tiers

def sample(t):
    g=dict(family='a',images=list('ABCD'),askKeep=True)
    v=dict(group=1,**g,reason=None if t else 'skip',tiers=t,
           keepers=[dict(image=g['images'][i],keep=None) for i,k in enumerate(t or []) if k==min(t)])
    return parse_tiers(dict(study='test',votes=[v]),[g],'test')

class Tiers(unittest.TestCase):
    def test_pairs(self):
        for t,n in [([1,2,2,2],3),([1,1,2,2],4),([2,2,2,4],3),([4,3,2,1],6),([1]*4,0)]:
            g,y,w,_=sample(t)
            self.assertEqual((y==1).sum(),n)
            self.assertAlmostEqual(w.sum(),5)
            if 0<n<6:self.assertAlmostEqual(w[y==.5][0]/w[y==1][0],.25)
            for (a,b),v in zip(g[0],y[0]):
                self.assertLessEqual(t[a],t[b])
                self.assertEqual(v==.5,t[a]==t[b])
    def test_fit(self):
        args=sample([3,1,3,1])[:3]
        w=fit_tiers(np.eye(4),*args)
        np.testing.assert_allclose(w[[0,1]],w[[2,3]])
        self.assertGreater(w[1],w[0])
    def test_independent_keepers(self):
        g=dict(family='a',images=list('ABCD'),askKeep=True,keeperScope='all')
        v=dict(group=1,**g,reason=None,tiers=[1,2,3,4],
               keepers=[dict(image=k,keep=y) for k,y in zip('ABCD',[False,True,None,False])])
        ballot=dict(study='test',votes=[v])
        np.testing.assert_array_equal(parse_tiers(ballot,[g],'test')[3],[[0,0],[1,1],[3,0]])
        v['keepers'].pop()
        with self.assertRaises(ValueError):parse_tiers(ballot,[g],'test')
    def test_abstain(self):
        self.assertEqual(len(sample(None)[0]),0)
        with self.assertRaises(ValueError):sample([1,1,0,2])
if __name__=='__main__':unittest.main()
