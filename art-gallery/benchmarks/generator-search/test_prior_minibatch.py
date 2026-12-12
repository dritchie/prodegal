import unittest
from unittest.mock import patch

import numpy as np

import optimize_priors as opt
from style_metrics import metrics


class MinibatchTest(unittest.TestCase):
    def test_measured_winner_changes_subsequent_proposals(self):
        rng=np.random.default_rng(17)
        rows=[]
        for j in range(96):
            e=rng.normal(size=7)
            rows.append(dict(seed=j,choices=dict(marks=['a','b'][j%2]),style=str(j%2),
                             nodes=4,artclip=55.,flow=False,e=e/np.linalg.norm(e),
                             h=rng.dirichlet(np.ones(8)),g={'node:curl':1,'node:ridge':j+1}))

        def simulate(first):
            calls=[]
            def measure(config,priors,seeds):
                calls.append((priors,seeds))
                control=metrics([rows[j] for j in seeds])
                return [dict(control,score=55+int(i==first)) for i in range(2)]
            with patch.object(opt,'config',return_value=dict(allowedChoices={},enabledEdits=[])), \
                 patch.object(opt,'library',return_value=dict(marks={'a':.5,'b':.5})), \
                 patch.object(opt,'study',return_value=rows), \
                 patch.object(opt,'render_proposals',side_effect=measure),patch('builtins.print'):
                prior,history=opt.optimize(1,17,12)
            self.assertEqual(len(calls),4)
            self.assertEqual(len({s for _,batch in calls for s in batch}),48)
            self.assertEqual(calls[-1][0][first],prior)
            self.assertEqual([h['selected'] for h in history if 'selected' in h],[first]*4)
            return calls
        a,b=simulate(0),simulate(1)
        self.assertEqual(a[0],b[0])
        self.assertNotEqual(a[1][0][1],b[1][0][1])
