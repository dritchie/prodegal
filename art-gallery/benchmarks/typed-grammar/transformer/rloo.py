"""One on-policy RLOO update per 128 unfiltered constrained programs."""
import argparse
import copy
import json
import math
import statistics
import time
from pathlib import Path

import numpy as np
from PIL import Image
import torch
from torch.nn import functional as F

import constraints
from rl_policy import load, sample, BATCH
from rl_rewards import Scorer, distance, save, ARCHIVE

STEPS=500
REVIEW={0,25,50,100,200,300,500}
LR=1e-6


def rewards(rows, valid, vectors, archive, stats):
    # All draws see the same archive from *before* this batch.
    d=distance(vectors,archive)
    reward=torch.full((len(rows),),-5.)
    for j,i in enumerate(valid):
        r=rows[i]
        q=(r['artclip']-stats['mean'])/stats['sd']
        z=(d[j].item()-stats['dmean'])/stats['dsd']
        div=max(-2.,min(1.,z))
        cost=math.log2(r['generatedNodes']/stats['nodes'])
        waste=r['deadNodes']/r['generatedNodes']
        reward[i]=q+.5*div-.1*cost-.1*waste
        r.update(quality=q,distance=d[j].item(),diversity=div,cost=cost,waste=waste)
    assert torch.isfinite(reward).all()
    for r,s in zip(rows,reward.tolist(),strict=True):
        r['reward']=s
    return reward


def groups(ids):
    group=[]
    for i in sorted(range(len(ids)),key=lambda j:len(ids[j])):
        if group and (len(group)+1)*len(ids[i])>8192:
            yield group
            group=[]
        group.append(i)
    yield group


def replay(vocab, seqs):
    # Use original sequences, including dead code. Padded positions never
    # contribute to the likelihood. Assert the target survives every mask.
    width=max(map(len,seqs))-1
    tokens=np.zeros((len(seqs),width+1),dtype=np.int64)
    masks=np.zeros((sum(len(x)-1 for x in seqs),vocab['size']),dtype=np.bool_)
    offset=0
    for j,seq in enumerate(seqs):
        tokens[j,:len(seq)]=seq
        state=constraints.grammar(vocab)
        allowed=next(state)
        for token in seq[1:]:
            assert allowed[token] and token!=0
            masks[offset]=allowed
            offset+=1
            allowed=state.send(token)
    return torch.from_numpy(tokens).cuda(),torch.from_numpy(masks).cuda()


def update(model, reference, optimizer, vocab, ids, reward, monitor):
    n=len(ids)
    advantage=((reward-reward.mean())*n/(n-1)).cuda()
    optimizer.zero_grad(set_to_none=True)
    kl=entropy=0.
    count=0
    for indices in groups(ids):
        seqs=[ids[i] for i in indices]
        tokens,legal=replay(vocab,seqs)
        keep=tokens[:,1:]!=0
        def distribution(net):
            with torch.autocast('cuda',dtype=torch.bfloat16):
                scores=net(tokens[:,:-1])[keep].float()
            return F.log_softmax(scores.masked_fill(~legal,-torch.inf),dim=-1)
        logp=distribution(model)
        chosen=logp.gather(1,tokens[:,1:][keep].unsqueeze(1)).squeeze(1)
        weights=advantage[indices,None].expand_as(keep)[keep]
        loss=-(chosen*weights).sum()/n
        with torch.no_grad():
            count+=len(chosen)
            entropy-=chosen.sum().item()
            if monitor:
                ref=distribution(reference)
                kl+=(logp.exp()*(logp-ref).masked_fill(~legal,0)).sum().item()
        loss.backward()
        del logp,chosen,loss
    grad=torch.nn.utils.clip_grad_norm_(model.parameters(),1.,error_if_nonfinite=True)
    assert grad.item()>0
    optimizer.step()
    return dict(grad=grad.item(),nll=entropy/count,kl=kl/count if monitor else None)


def snapshot(root,step,pixels,rows):
    folder=root/f'gallery-{step:03}'
    folder.mkdir(exist_ok=True)
    for i in range(min(len(rows),24)):
        if i in pixels:
            Image.fromarray(pixels[i]).save(folder/f'{i}.webp',lossless=True)
    (folder/'rows.json').write_text(json.dumps(rows[:24]))


def run(root,smoke=False,resume=False):
    model,cfg,vocab=load()
    reference=copy.deepcopy(model).requires_grad_(False)
    optimizer=torch.optim.AdamW(model.parameters(),lr=LR,weight_decay=0.,fused=True)
    scorer=Scorer()
    try:
        if smoke:
            rows,vectors=torch.load(root/'cal-00.pt',weights_only=True)
            vals=torch.tensor([r['artclip'] for r in rows if r['stage']=='rendered'])
            stats=dict(mean=vals.mean().item(),sd=vals.std().item(),nodes=32,dmean=.2,dsd=.1)
            archive=vectors
        else:
            baseline=torch.load(root/'reference.pt',weights_only=True)
            stats,archive=baseline['stats'],baseline['archive']
        torch.manual_seed(812941 if smoke else 812942)
        start=0
        if resume:
            ck=torch.load(root/'latest.pt',weights_only=True,map_location='cpu')
            model.load_state_dict(ck['model'])
            optimizer.load_state_dict(ck['optimizer'])
            archive,start=ck['archive'],ck['step']
            torch.cuda.set_rng_state(ck['rng'])
        elif not smoke:
            assert not (root/'latest.pt').exists()
        for step in range(start,1 if smoke else STEPS+1):
            tic=time.monotonic()
            ids=sample(model,cfg,vocab,16 if smoke else BATCH)
            sampled=time.monotonic()
            rows,valid,vectors,pixels=scorer.score(ids,1000000+step*BATCH)
            reward=rewards(rows,valid,vectors,archive,stats)
            scored=time.monotonic()
            if step in REVIEW and not smoke:
                snapshot(root,step,pixels,rows)
            extra={}
            if step<STEPS:
                extra=update(model,reference,optimizer,vocab,ids,reward,step%10==0 or step==1)
                archive=torch.cat((archive,vectors))[-ARCHIVE:].clone()
                torch.cuda.synchronize()
            if smoke:
                change=(model.embed.weight-reference.embed.weight).abs().max().item()
                assert 0<change<1e-4 and abs(extra['kl'])<1e-5
                print('smoke passed',len(valid),change,extra,flush=True)
                return
            def mean(key):
                return statistics.mean(rows[j][key] for j in valid)
            metrics=dict(policy_step=step,updates=min(step+1,STEPS),rendered=len(valid),
                         reward=reward.mean().item(),length=statistics.mean(map(len,ids)),
                         **{k:mean(k) for k in ('artclip','quality','diversity','distance',
                                               'generatedNodes','deadNodes','waste')},**extra,
                         sample_s=sampled-tic,score_s=scored-sampled,elapsed=time.monotonic()-tic)
            batch=root/f'batch-{step:03}.json'
            batch.write_text(json.dumps(dict(metrics=metrics,rows=rows,ids=ids),allow_nan=False))
            if step<STEPS and (step<2 or (step+1)%5==0):
                state=dict(model=model.state_dict(),optimizer=optimizer.state_dict(),archive=archive,
                           step=step+1,rng=torch.cuda.get_rng_state(),config=dict(model=cfg))
                save(state,root/'latest.pt')
                if step+1 in REVIEW:
                    save(dict(model=state['model'],step=step+1,config=state['config']),
                         root/f'policy-{step+1:03}.pt')
            with (root/'metrics.jsonl').open('a') as f:
                print(json.dumps(metrics,allow_nan=False),file=f)
            print(json.dumps(metrics),flush=True)
    finally:
        scorer.close()


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('root',type=Path)
    p.add_argument('--smoke',action='store_true')
    p.add_argument('--resume',action='store_true')
    args=p.parse_args()
    run(args.root,args.smoke,args.resume)
