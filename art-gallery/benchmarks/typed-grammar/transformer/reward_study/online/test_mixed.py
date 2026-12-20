import unittest
from mixed_results import summarize

class Evaluation(unittest.TestCase):
    def test_current_only_never_counts(self):
        row=dict(kind='blind',current=[False,True,False,True],tiers=[2,1,3,2],keepers=[])
        other=dict(row,kind='high',current=[True]*4,tiers=[1,2,3,4])
        rows=[row]*20
        result=summarize(rows+[other]*20)
        self.assertEqual(result,summarize(rows))
        self.assertEqual(result['pairs'],[60,20,0])
        self.assertEqual(result['sets'],20)
        self.assertEqual(result['share'],.875)
    def test_skip_and_ties(self):
        row=dict(kind='blind',current=[True,False,False,True],tiers=[1]*4,keepers=[])
        self.assertEqual(summarize([row]+[dict(row,tiers=None)]*19)['pairs'],[0,4,0])
    def test_mislabeled(self):
        with self.assertRaises(AssertionError):
            summarize([dict(kind='blind',current=[True]*4)]*20)
if __name__=='__main__':unittest.main()
