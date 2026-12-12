"""Soft visual categories. Fit calibration once, independently of candidates."""
import json
from pathlib import Path

import numpy as np
from style_metrics import path, compare
from quality import root
from prior_objective import WEIGHTS, FLOOR
from style_encoder import classify, NAMES, SIGNATURE

REFERENCE = Path(__file__).with_name('aesthetic-reference.json')

def features(rows):
    return classify([path(r) for r in rows])

def calibrate(rows):
    w = features(rows)
    x = np.array([r['artclip'] for r in rows])
    mu = x@w/w.sum(0)
    sd = np.sqrt(((x[:,None]-mu)**2*w).sum(0)/w.sum(0))
    return dict(classifier=SIGNATURE,reference=[553,554],categories=NAMES,mean=mu.tolist(),sd=sd.tolist(),
                mass=w.sum(0).tolist(),scale=float(x.std()))

def evaluate(rows):
    ref=json.loads(REFERENCE.read_text())
    if ref.get('classifier') != SIGNATURE or ref['categories'] != NAMES:
        raise ValueError('Rebuild the frozen style reference for this classifier')
    w=features(rows)
    x=np.array([r['artclip'] for r in rows])
    z=(((x[:,None]-ref['mean'])/ref['sd'])*w).sum(1)
    share=w.mean(0)
    leaders=w[np.argsort(-z,kind='stable')[:len(rows)//5]].mean(0)
    def balance(p):
        return float(-p@np.log(p)/np.log(len(p)))
    return dict(membership=w,adjusted=z,share=share,leaders=leaders,
                quality=float(z.mean()*ref['scale']),
                balance=(balance(share)+balance(leaders))/2)

def compare_styles(rows,control,metrics):
    # Old controls have an explicit black material. Compare equal pixels
    # with the same cleaned graph on both sides when only that layer changed.
    control=[r if r['sha256']==c['sha256'] and r['nodes']<c['nodes'] else c
             for r,c in zip(rows,control,strict=True)]
    a,b=evaluate(rows),evaluate(control)
    paired=compare(rows,control)
    # Replace only the raw score contribution. Keep node and library costs.
    cost=metrics['score']-np.mean([r['artclip'] for r in control])-metrics['net']
    # Recompute the node charge on comparable graphs, retaining library cost.
    old_ratio=metrics['nodes']/metrics['referenceNodes']
    ratio=metrics['nodes']/np.mean([r['nodes'] for r in control])
    cost+=2*(max(0,np.log2(ratio))-max(0,np.log2(old_ratio)))
    variety=sum(w*(paired['retention'][k]-1) for k,w in WEIGHTS.items())
    gain=a['quality']-b['quality']+3*(a['balance']-b['balance'])+variety-cost
    return dict(categories=NAMES,share=a['share'].tolist(),leaders=a['leaders'].tolist(),
                quality=a['quality'],balance=a['balance'],gain=float(gain),
                retention=paired['retention'],eligible=min(paired['retention'].values())>=FLOOR)

def rank_pairs(report, pairs):
    """Require both blocks to pass both local and long-term variety checks."""
    by_id={r['iteration']:r for r in report}
    ranked=[]
    for dev,rep in pairs:
        trials=[by_id[i] for i in (dev,rep)]
        scores=[t['aesthetic']['gain'] for t in trials]
        if min(scores)>0 and all(t['aesthetic']['eligible'] and t['aesthetic']['longFloor']>=FLOOR for t in trials):
            ranked.append((float(np.mean(scores)),dev,rep))
    return sorted(ranked,reverse=True)

if __name__=='__main__':
    import sys
    report=json.loads((root/'style-data/study.json').read_text())
    pairs=[tuple(map(int,arg.split(','))) for arg in sys.argv[1:]]
    for gain,dev,rep in rank_pairs(report,pairs):
        print(dev,rep,round(gain,4))
