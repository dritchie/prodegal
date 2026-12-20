import json,tempfile,unittest
from pathlib import Path
import numpy as np
from keeper_challenge import summarize,check_native

class Challenges(unittest.TestCase):
    def test_only_original_vs_high(self):
        kinds=['mutation','high','keeper','high']
        rows=[dict(kinds=kinds,tiers=t) for t in ([1,1,2,3],[4,2,2,3],None)]
        rows.append(dict(kinds=['retrieval']*4,tiers=[1,2,3,4]))
        self.assertEqual(summarize(rows),dict(ranked=2,wins=2,ties=1,losses=1,share=.625))
        self.assertIsNone(summarize(rows[-2:])['share'])

    def test_native_reversal_excludes_only_failed_alternative(self):
        a=[dict(challenge=True,weight=[1],heldout=2)]
        g=[[dict(kind=k,key=str(i),anchor=0) for i,k in enumerate(['mutation','high','keeper','high'])]]
        with tempfile.TemporaryDirectory() as folder:
            d=Path(folder)
            with self.assertRaises(ValueError):
                check_native(d,a,g,dict(x=np.array([[0],[1],[2],[3]])))
            self.assertEqual(json.loads((d/'exclude.json').read_text()),['1'])
            check_native(d,a,g,dict(x=np.array([[0],[4],[2],[3]])))
