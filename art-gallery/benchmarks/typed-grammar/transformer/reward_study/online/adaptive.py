"""Match within live mapping families. Quotas are explicit so later audits can revise them."""
import json
import subprocess
import numpy as np

def families(d,names):
    cache={}
    sequences=[]
    for name in names:
        batch,i=name.rsplit('-',1)
        if batch not in cache:
            cache[batch]=json.loads((d/(batch+'.json')).read_text())['ids']
        sequences.append(cache[batch][int(i)])
    codes=json.loads(subprocess.check_output(['node','online/trend_decode.mjs'],input=json.dumps(sequences).encode()))
    return np.array([int('=map_hyperbolic(' in c)+2*int('=map_wallpaper(' in c) for c in codes])

def select(rng,free,sig,pol,style,flags,target,quotas):
    # Fill scarce cells first, restarting if near-duplicate exclusions block a cell.
    if any(np.sum(free&(style==t)&(pol==step))<16 for t in range(5) for step in (0,target)):
        return None
    for _ in range(30):
        available=free.copy()
        groups=[]
        expected=0
        counts=np.zeros(5,int)
        for f in sorted(range(4),key=lambda k:np.sum(free&(flags==k))):
            for _ in range(quotas[f]):
                capacity=np.minimum(*[np.bincount(style[available&(pol==step)&(flags==f)],minlength=5)//2 for step in (0,target)])
                choices=np.flatnonzero((capacity>0)&(counts<8))
                if not len(choices):break
                # For mapped groups favor styles with few unmapped draws.
                scarce=np.bincount(style[available&(pol==target)&(flags==0)],minlength=5)
                priority=counts+rng.random(5)+(np.minimum(scarce/2,8) if f else 0)
                t=choices[priority[choices].argmin()]
                for attempt in range(100):
                    group=[]
                    for step in rng.permutation([0,0,target,target]):
                        pool=np.flatnonzero(available&(pol==step)&(style==t)&(flags==f))
                        if group:
                            dist=1-sig[pool]@sig[group].T
                            good=np.flatnonzero(dist.min(1)>.085)
                            pool=pool[good[dist[good].mean(1).argsort()[:8]]]
                        if not len(pool):break
                        group.append(int(rng.choice(pool)))
                    if len(group)==4:break
                if len(group)!=4:break
                available[(sig@sig[group].T).max(1)>.96]=False
                groups.append(group)
                counts[t]+=1
            expected+=quotas[f]
            if len(groups)!=expected:break
        if len(groups)==40:
            rng.shuffle(groups)
            return groups
    return None
