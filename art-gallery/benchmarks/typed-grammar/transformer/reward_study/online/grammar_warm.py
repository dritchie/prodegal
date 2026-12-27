"""Disjoint, frozen behavior-policy batches. Short drift check with optimizer history."""
from grammar_reuse_fp import enable_fp32
import grammar_reuse as r
import torch,numpy as np
enable_fp32()
r.amp=False
sets=r.sets
groups=[r.group(np.arange(i,i+32)) for i in range(0,256,32)]
out={}
grads=[[],[]]
for g in groups:
    r.net.zero_grad(set_to_none=True)
    for inp,old,adv in g:
        (-(r.forward(inp)*adv[inp[2]]).sum()/32).backward()
    for i,ps in enumerate(sets):
        grads[i].append(torch.cat([p.grad.flatten() for p in ps]))
for i,gs in enumerate(grads):
    z=torch.stack(gs)
    gram=z@z.T
    cos=torch.nn.functional.normalize(z)@torch.nn.functional.normalize(z).T
    print(i,'pair cosine',cos[torch.triu_indices(8,8,1).unbind()].mean().item())
    out[str(i)]=dict(gram=gram.tolist(),cos=cos.tolist())
del grads,gs,z
for mode,repeats,lr,mult in [('global',1,1,1),('split',1,1,1),('half numeric',1,1,.5),('double numeric',1,1,2),('reuse',2,1,1),('matched',2,.5,1),('reuse4',4,.25,1)]:
    trials=[]
    for i in range(8):
        r.net.load_state_dict(r.initial)
        opt=torch.optim.AdamW([dict(params=ps,lr=1e-6*lr*factor) for ps,factor in zip(sets,[mult,1.])],weight_decay=0.,fused=True)
        for j in range(6):
            for _ in range(repeats):
                r.update(groups[(i+j)%8],opt,mode)
        trials.append(r.evaluate(groups[(i+6)%8]+groups[(i+7)%8]))
    out[mode]=trials
    print(mode,np.mean([a['objective'] for a in trials]),np.mean([a['kl'] for a in trials]))
r.save(r.d/'warm.json',out)
