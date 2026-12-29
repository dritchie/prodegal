"""Run under watch.py in keeper12088. Read frozen rollouts only."""
from pathlib import Path
import sys
sys.path.insert(0,'packages')
import numpy as np
out=Path('keeper-estimator');out.mkdir(exist_ok=True)
def store_result(name,**data):
 t=out/'tmp.npz';np.savez(t,**data);t.replace(out/(name+'.npz'))
if not (out/'kernel.npz').exists():
 # Reconstruct the same multiscale TIPS kernel and full corrected target.
 exec(Path('keeper_mmd.py').read_text().split("savepart('meta'")[0].replace("out=Path('keeper-hybrid' if hybrid else 'keeper-mmd')","out=Path('keeper-estimator')"))
 a=space('tips');z=a[n+pools['shared']]
 scale=(1-(a[:n][orig][:4000:2]*a[:n][orig][1:4000:2]).sum(1)).median()
 def kernel(t):
    d=(1-z@t.T).clamp_min(0)/scale
    return (sum(torch.exp(-s*d) for s in [.5,2,8])/3).cpu().numpy()
 store_result('kernel',K=kernel(z),T=kernel(a[:n][pos]),w=W[:,2].cpu().numpy())
 # Free the feature bank before score-gradient replay.
 import os
 os.execv(sys.executable,[sys.executable,'-u',__file__])
from grammar_reuse_fp import enable_fp32
enable_fp32()
import grammar_reuse as pol
import torch,json,gzip
pol.amp=False
net=pol.net
torch.set_num_threads(2)
for step in [0,750]:
 if (out/f'g{step}.npz').exists():continue
 if step:net.load_state_dict(torch.load(f'prune9/policy-{step}.pt',map_location='cpu',weights_only=True)['model'])
 folder=Path(f'prune9/{step}/reuse' if step else 'pilot250/initial')
 traces=[];q=[];adv=[];nodes=[];cost=[];probe=[]
 for j in range(4):
    d=folder/f'eval{j}'
    t,v,_=torch.load(d/'rollout.pt',map_location='cpu',weights_only=False)
    rows=json.load(gzip.open(d/'rows.gz'))
    for i in np.load(d/'features.npz')['ix']:
        r=rows[i];traces.append(t[i]);q.append(r['q']);adv.append(v[i]);nodes.append(r['nodes'])
        cost.append(r.get('audit',{}).get('cost',0));probe.append('audit'in r)
 pol.traces=traces
 N=len(traces);P=sum(p.numel() for p in net.parameters())
 print(step,N,P)
 A=torch.empty((N,P),dtype=torch.float16,device='cpu')
 norms=[]
 for i in range(N):
    net.zero_grad(set_to_none=True)
    pol.forward(pol.inputs([i])).sum().backward()
    g=torch.cat([(p.grad if p.grad is not None else torch.zeros_like(p)).flatten() for p in net.parameters()])
    norms.append(g.norm().item());A[i].copy_(g/norms[-1])
    if i%100==0:print(step,i)
 G=torch.zeros(N,N,device='cuda')
 for chunk in A.split(65536,1):
    h=chunk.contiguous().cuda().float();G.addmm_(h,h.T)
 del A
 np.testing.assert_allclose(G.diag().cpu().numpy(),1,atol=.001)
 store_result(f'g{step}',G=G.cpu().numpy()*np.outer(norms,norms),q=q,adv=adv,nodes=nodes,cost=cost,probe=probe)
print('complete')
