import unittest,collections,tempfile
from pathlib import Path
from unittest.mock import patch
import grammar_active as a

class ActiveTest(unittest.TestCase):
    def test_blocks(self):
        for part in range(800,825):
            self.assertEqual(collections.Counter(a.schedule(part)),a.quota)
            self.assertEqual(a.schedule(part),a.schedule(part))
            self.assertEqual(len(a.schedule(part)),200)

    def test_background_rendering(self):
        for n in (0,200,1193,4800):
            self.assertEqual(a.batch_size(n,False),36)
            self.assertEqual(a.batch_size(n,True),0)
        self.assertEqual(a.batch_size(4999,False),1)
        self.assertEqual(a.batch_size(5000,False),0)

    def test_restore(self):
        g=a.g
        with tempfile.TemporaryDirectory() as d,patch.multiple(g,create=True,
                study='grammar-active-v1',votes=Path(d)/'votes.json',
                book=dict(items=[dict(id=8,sha='x'),dict(id=4,sha='y')],assignment={'8':['test',None]}),
                ballot=dict(viewed=[],keepers=[],paused=False)):
            result=g.sync(dict(study=g.study,offset=0,restore=True,paused=False,votes=dict(viewed=[4,8],keepers=[4])))
            self.assertEqual(result['saved']['keepers'],[4])
            self.assertEqual(result['saved']['hashes'],['x','y'])
            self.assertNotIn('assignment',result)
            self.assertRaises(ValueError,g.sync,dict(study='grammar-keepers-v1'))
