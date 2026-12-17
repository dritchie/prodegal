"""Continue RLOO in evaluated blocks, with an optional overnight time budget."""
import json
import math
import statistics
import sys
import time
from pathlib import Path

BLOCK = 200
MAX_STEP = 1700
DRAWS = 512


def write(path, data):
    tmp = path.with_suffix('.tmp')
    tmp.write_text(json.dumps(data, allow_nan=False))
    tmp.replace(path)


def window(history):
    return {k: statistics.mean(x[k] for x in history)
            for k in ('reward','artclip','distance','rendered','waste','elapsed')}


def decision(history, base, previous, current):
    # Use 100 updates on each side of the latest block's midpoint. The
    # fixed-archive evaluation also tests whether a moving archive inflated reward.
    early, late = window(history[-200:-100]), window(history[-100:])
    trend = late['reward'] - early['reward']
    gain = current['reward'] - previous['reward']
    reasons = []
    if late['rendered'] < 0.98*128 or current['success'] < .98:
        reasons.append('Execution success below 98%')
    if current['spread'] < .85*base['spread'] or late['distance'] < .85*base['distance']:
        reasons.append('Visual diversity fell below 85% of baseline')
    if current['near'] > base['near']+.05:
        reasons.append('Near-duplicate rate rose by over five percentage points')
    if current['flat'] > base['flat']+.05:
        reasons.append('Low-contrast rate rose by over five percentage points')
    if late['waste'] > .05:
        reasons.append('More than 5% mean dead code')
    if current['artclip'] < base['artclip']-1 or late['artclip'] < early['artclip']-.25:
        reasons.append('Aesthetic score regressed')
    if gain < -.10 or trend < -.015:
        reasons.append('Reward regressed')
    elif not (trend >= .01 or (gain >= .04 and trend >= 0)):
        reasons.append('No clear recent progress')
    return dict(early=early, late=late, trend=trend, gain=gain, reasons=reasons)


def inspect_policy(model, cfg, vocab, scorer, ref, step, out, check):
    import torch
    from rl_policy import BATCH, sample
    from rloo import rewards, snapshot
    rows, vectors, flat = [], [], 0
    # Paired seeds across policies, disjoint from training. Restore the CUDA
    # generator even when an evaluation raises.
    with torch.random.fork_rng(devices=[0]):
        for start in range(0,DRAWS,BATCH):
            check()
            torch.cuda.manual_seed(9100042+start)
            ids = sample(model,cfg,vocab)
            batch, good, v, rgb = scorer.score(ids,9000000+start)
            rewards(batch,good,v,ref['archive'],ref['stats'])
            if not start:
                snapshot(out,step,rgb,batch)
            flat += sum(im.mean(axis=2).std()<2.55 for im in rgb.values())
            rows.extend(batch)
            vectors.append(v)
            write(out/f'eval-{step}-{start}.json',dict(rows=batch,ids=ids))
    x = torch.cat(vectors)
    similarity = x@x.T
    similarity.fill_diagonal_(-torch.inf)
    nearest = 1-similarity.amax(1)
    good = [r for r in rows if r['stage']=='rendered']
    return dict(step=step, success=len(good)/DRAWS, flat=flat/len(good),
                near=(nearest<.005).float().mean().item(),spread=nearest.median().item(),
                reward=statistics.mean(r['reward'] for r in rows),
                **{k:statistics.mean(r[k] for r in good) for k in ('distance','artclip','generatedNodes')})


class Deadline(Exception):
    pass


def continue_state(out,history):
    state=json.loads((out/'state.json').read_text())
    assert state['status']=='Update limit reached' and state['step']==MAX_STEP
    history.extend(json.loads(s) for s in (out/'metrics.jsonl').read_text().splitlines())
    assert [x['policy_step'] for x in history]==list(range(state['step']))
    assert state['evaluations'][0]['step']==0
    assert state['evaluations'][-1]['step']==state['decisions'][-1]['step']==state['step']
    assert not state['decisions'][-1]['reasons']
    state.update(deadline=None)
    return state


def run(root, deadline):
    import torch
    from rl_policy import BATCH, load, sample
    from rl_rewards import Scorer, save
    from rloo import LR, rewards, update

    out = root/'overnight'
    unlimited=deadline is None
    if not unlimited:
        out.mkdir(exist_ok=False)
    history = [json.loads(s) for s in (root/'metrics.jsonl').read_text().splitlines()]
    assert [x['policy_step'] for x in history]==list(range(501))
    assert history[-1]['updates']==500
    history.pop()  # Evaluation only
    if unlimited:
        state=continue_state(out,history)
        start=state['step']
        source=out/f'checkpoint-{start}.pt'
    else:
        start=500
        state=dict(deadline=deadline,step=start,target=start,evaluations=[],decisions=[])
        source=root/'latest.pt'
    ck=torch.load(source,map_location='cpu',weights_only=True)
    assert ck['step']==start
    ref = torch.load(root/'reference.pt',weights_only=True)
    model,cfg,vocab = load()
    import copy
    reference=copy.deepcopy(model).requires_grad_(False)
    optimizer=torch.optim.AdamW(model.parameters(),lr=LR,weight_decay=0.,fused=True)
    optimizer.load_state_dict(ck['optimizer'])
    scorer=Scorer()
    step=start
    archive=ck['archive']


    def report(status):
        state.update(status=status,step=step,timestamp=time.time())
        write(out/'state.json',state)
        print(status,step,flush=True)

    def check():
        if not unlimited and time.time()>deadline-120:
            raise Deadline
        if (out/'STOP').exists():
            raise Deadline

    def checkpoint(permanent=False):
        obj=dict(model=model.state_dict(),optimizer=optimizer.state_dict(),archive=archive,
                 step=step,rng=torch.cuda.get_rng_state(),config=dict(model=cfg))
        save(obj,out/'latest.pt')
        if permanent:
            save(obj,out/f'checkpoint-{step}.pt')

    def assess(which):
        report(f'Evaluating step {which}')
        result=inspect_policy(model,cfg,vocab,scorer,ref,which,out,check)
        state['evaluations'].append(result)
        print(json.dumps(result),flush=True)
        return result

    try:
        torch.cuda.set_rng_state(ck['rng'])
        if unlimited:
            base=state['evaluations'][0]
            previous=state['evaluations'][-2]
        else:
            base=assess(0)
            model.load_state_dict(torch.load(root/'policy-300.pt',map_location='cpu',weights_only=True)['model'])
            previous=assess(300)
        model.load_state_dict(ck['model'])
        del ck
        while True:
            if unlimited and step==start:
                # The previous run already evaluated this exact checkpoint.
                current=state['evaluations'][-1]
                gate=state['decisions'][-1]
            else:
                current=assess(step)
                gate=decision(history,base,previous,current)
                gate['step']=step
                state['decisions'].append(gate)
                print(json.dumps(gate),flush=True)
            if gate['reasons']:
                return report('Stopped · '+', '.join(gate['reasons']))
            if not unlimited and step>=MAX_STEP:
                return report('Update limit reached')
            # Only begin another full block if there is time for its review.
            need=(BLOCK+DRAWS//BATCH)*gate['late']['elapsed']*1.05+150
            if not unlimited and time.time()+need>=deadline:
                return report('Insufficient time for another block')
            state['target']=step+BLOCK
            previous=current
            report('Training')
            while step<state['target']:
                check()
                tic=time.monotonic()
                ids=sample(model,cfg,vocab)
                sampled=time.monotonic()
                rows,valid,vectors,_=scorer.score(ids,1000000+step*BATCH)
                reward=rewards(rows,valid,vectors,archive,ref['stats'])
                scored=time.monotonic()
                extra=update(model,reference,optimizer,vocab,ids,reward,step%10==0)
                archive=torch.cat((archive,vectors))[-len(archive):].clone()
                torch.cuda.synchronize()
                metrics=dict(policy_step=step,updates=step+1,rendered=len(valid),
                             reward=reward.mean().item(),length=statistics.mean(map(len,ids)),
                             **{k:statistics.mean(rows[j][k] for j in valid) for k in
                                ('artclip','quality','diversity','distance','generatedNodes','deadNodes','waste')},
                             **extra,sample_s=sampled-tic,score_s=scored-sampled,elapsed=time.monotonic()-tic)
                write(out/f'batch-{step}.json',dict(metrics=metrics,rows=rows,ids=ids))
                history.append(metrics)
                with (out/'metrics.jsonl').open('a') as f:
                    print(json.dumps(metrics,allow_nan=False),file=f)
                step+=1
                if step%5==0 or (unlimited and step==start+1):
                    checkpoint(step%100==0)
                    report('Training')
                if step%25==0:
                    recent=window(history[-25:])
                    if recent['rendered']<.98*BATCH or recent['distance']<.85*base['distance'] or recent['waste']>.05:
                        return report('Stopped · reliability, diversity or dead code safeguard')
    except Deadline:
        if step>start:
            checkpoint()
        report('Time limit or stop request')
    finally:
        scorer.close()


if __name__=='__main__':
    run(Path(sys.argv[1]),None if sys.argv[2]=='--until-stop' else int(sys.argv[2]))
