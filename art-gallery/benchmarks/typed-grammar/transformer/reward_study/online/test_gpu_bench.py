"""CPU check of compacted attention with non-contiguous finished programs."""
import sys
from pathlib import Path
from types import SimpleNamespace
import unittest
import torch
from grammar_gpu_bench import generate
from grammar_dual import Pair
from unittest.mock import Mock

sys.path.insert(0,str(Path(__file__).resolve().parents[3]/'portable'))
from number_train import Network

class SplitTest(unittest.TestCase):
    def test_alignment(self):
        pair=Pair.__new__(Pair)
        pair.conn=Mock()
        net=torch.nn.Linear(2,3)
        seed=817000
        other=seed ^ (1<<31)
        pair.recv=Mock(side_effect=[other,(list(range(64,128)),list(range(64,128)))])
        draw=Mock(return_value=(list(range(64)),list(range(64))))
        rows,traces=pair.generate(net,None,seed,draw)
        draw.assert_called_once_with(None,seed,64)
        self.assertEqual(rows,list(range(128)))
        self.assertEqual(rows,traces)
        cmd,(sent,state)=pair.conn.send.call_args.args[0]
        self.assertEqual((cmd,sent),('generate',other))
        torch.testing.assert_close(torch.from_numpy(state['weight']),net.weight)

class CompactTest(unittest.TestCase):
    def test_prefix(self):
        torch.manual_seed(42)
        net=Network('mixture',vocab=18,width=32,layers=2,heads=2,context=16).eval()
        lengths=[5,2,8,2,3,1,8,4]
        n=len(lengths)
        p=SimpleNamespace(net=net,data=None,ev=SimpleNamespace(ask=None))
        @torch.no_grad()
        def rollout(model,data,js,count,seed):
            cache=[tuple(torch.zeros(n,2,16,16) for _ in range(2)) for _ in net.blocks]
            for t in range(max(lengths)):
                p.state=[([1,2] if t%2 else {'k':0}) if t<l else None for l in lengths]
                x=torch.randint(1,16,(n,1))
                u=torch.rand(n,1)
                h=model.hidden(x,u,cache,t)
                for i,l in enumerate(lengths):
                    if t<l:p.hist[i].append(h[i].clone())
            return [dict(length=l) for l in lengths]
        p.ev.generate=rollout
        _,a,_=generate(p,None,n,22)
        _,b,_=generate(p,None,n,22,True)
        for left,right in zip(a,b):
            torch.testing.assert_close(torch.stack(left),torch.stack(right),atol=1e-5,rtol=1e-5)

if __name__=='__main__':unittest.main()
