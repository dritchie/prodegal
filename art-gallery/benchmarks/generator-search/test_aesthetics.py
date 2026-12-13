import json
import unittest

import numpy as np

from aesthetics import NAMES, REFERENCE, evaluate, rank_pairs
from style_report import study


class AestheticTest(unittest.TestCase):
    def test_reference(self):
        reference = json.loads(REFERENCE.read_text())
        self.assertEqual(NAMES, reference['categories'])
        result = evaluate(study(553)+study(554))
        w = result['membership']
        self.assertEqual(w.shape, (1024, 5))
        np.testing.assert_allclose(w.sum(axis=1), 1)
        np.testing.assert_allclose(w.sum(axis=0), reference['mass'])
        self.assertAlmostEqual(result['quality'], 0)
        self.assertAlmostEqual(result['leaders'].sum(), 1)
        self.assertTrue(0 <= result['balance'] <= 1)

    def test_both_blocks_must_pass(self):
        report = [dict(iteration=i, aesthetic=dict(gain=g, eligible=True, longFloor=f))
                  for i,(g,f) in enumerate([(1,1),(.5,.95),(2,.94),(-.1,1)])]
        self.assertEqual(rank_pairs(report, [(0,1),(0,2),(0,3)]),[(.75,0,1)])
        report[0]['aesthetic']['eligible']=False
        self.assertEqual(rank_pairs(report, [(0,1)]),[])

    def test_zero_shot_weights(self):
        from style_encoder import probabilities
        texts=np.repeat(np.eye(5)[:,None,:],3,axis=1)
        images=np.eye(5)
        w=probabilities(images,texts,100)
        np.testing.assert_array_equal(w.argmax(axis=1),np.arange(5))
        np.testing.assert_allclose(w.sum(axis=1),1)
        np.testing.assert_allclose(w,probabilities(2*images,texts*[1,2,3,4,5],100))
        np.testing.assert_allclose(w[:1],probabilities(images[:1],texts,100))

    def test_atmospheric_example(self):
        rows=study(906)
        self.assertEqual(rows[52]['seed'],9360053)
        result=evaluate(rows)
        self.assertEqual(NAMES[result['membership'][52].argmax()],'Atmospheric')
