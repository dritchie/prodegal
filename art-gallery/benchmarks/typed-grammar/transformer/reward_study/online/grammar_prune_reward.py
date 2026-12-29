"""Counterfactual audit. Never replace the generated graph or its DPP embedding."""
import contextlib, json, math, random, subprocess
from pathlib import Path
import numpy as np
from grammar_pruning import select

SETTINGS=dict(sample=32,weight=.8,sigma=.005,explore=.15)
def build_prior(src):
    counts={}
    for k in range(3):
        for row in json.loads((src/f'{k}.json').read_text()):
            for label,_,hit,*_ in row.get('tests',[]):
                c=counts.setdefault(label,[1,4])
                c[0]+=int(hit)
                c[1]+=1
    return {k:h/n for k,(h,n) in sorted(counts.items())}

@contextlib.contextmanager
def pruning_bridge():
    path=Path('../../../numbers_audit.mjs')
    if not path.exists():path=Path('../../../numbers.mjs')
    with subprocess.Popen(['node',path],text=True,stdin=-1,stdout=-1) as js:
        try:yield js
        finally:js.stdin.close()

def cost(n,d,rms):
    return SETTINGS['weight']*math.log2(n/(n-d))*math.exp(-(rms/SETTINGS['sigma'])**2)

def subtract(reward,advantage,costs):
    # A different draw's cost enters only through the leave-one-out baseline.
    return reward-costs,advantage-costs+(costs.sum()-costs)/(len(costs)-1)

def audit(rows,ix,images,seed,prior,ask,render):
    rng=random.Random(seed+710019)
    optional=ask(dict(pruningSchema=True))
    assert optional and len(ix)>=SETTINGS['sample']
    selected=rng.sample(ix,SETTINGS['sample'])
    trials={}
    for i in selected:
        nodes=rows[i]['typed']
        assert len(nodes)==len(rows[i]['ops'])
        edit=select(nodes,optional,rng,prior,lambda a:ask(dict(pruningEdit=a)),SETTINGS['explore'])
        if edit:trials[i]=edit
    for r in rows:r.pop('typed',None)
    # Preserve original indices for crash isolation. Invalid edits incur no penalty.
    alternatives=render([{'g':trials[i]['g']} if i in trials else {} for i in range(len(rows))])
    if trials and not alternatives:raise RuntimeError('All counterfactual renders failed')
    costs=np.zeros(len(rows))
    exact=small=0
    for i,alt in alternatives.items():
        e=trials[i]
        rms=float(np.sqrt(np.mean((np.asarray(images[i],dtype=np.float32)-np.asarray(alt))**2))/255)
        costs[i]=cost(len(rows[i]['ops']),e['d'],rms)
        exact+=int(rms==0)
        small+=int(rms<=SETTINGS['sigma'])
        rows[i]['audit']=dict(edit=e['label'],removed=e['d'],rms=rms,cost=costs[i])
    return costs[ix],dict(probes=len(alternatives),probeFailed=len(trials)-len(alternatives),
        invisible=exact,negligible=small,pruneCost=float(costs.mean()),pruneMax=float(costs.max()))
if __name__=='__main__':
    print(json.dumps(build_prior(Path('prune-audit')),sort_keys=True))
