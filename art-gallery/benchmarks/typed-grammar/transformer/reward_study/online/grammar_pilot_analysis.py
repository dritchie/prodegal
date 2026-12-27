"""Inspect paired batch differences. Evaluation batches use seeds independent of training."""
from pathlib import Path
import sys,json,numpy as np
p=Path(__file__).resolve().parents[5]/'dist/graph-training/rloo/keeper-e10/pilot-data'
extended="--to250" in sys.argv
if extended:p=p.with_name("pilot250-data")
data=json.loads((p/'progress.json').read_bytes())['files']
for stage in ('history','eval'):
    stats={}
    print(stage)
    for name in ['initial','baseline','reuse','double']:
        rows=data.get(name+'/'+stage+'.json')
        if not rows:continue
        if stage=='history':assert len(rows)==(250 if extended else 50)
        stats[name]={k:np.array([r[k] for r in rows]) for k in ('valid','quality','reward','utility','diversity','nodes','kl','solid','update' if stage=='history' else 'render')}
        elapsed=[sum(r.get(k,0) for k in ['generate','render','score','update']) for r in rows]
        print(name,len(rows),{k:round(float(v.mean()),7) for k,v in stats[name].items()},'time',round(sum(elapsed),1),'fail',sum(128-r['valid'] for r in rows))
    if stage=='eval' and len(stats)==(3 if extended else 4) and all(len(x['quality'])==4 for x in stats.values()):
        for name in stats:
            print(name,'scores, utility',stats[name]['quality'].round(4),stats[name]['utility'].round(4))
        for name,ref in [('baseline','initial'),('reuse','baseline'),('double','baseline'),('reuse','double')]:
            if name not in stats or ref not in stats:continue
            print(name,ref)
            for k in ('quality','utility','diversity'):
                x=stats[name][k]-stats[ref][k]
                print(k,round(x.mean(),5),'paired half interval',round(3.182*x.std(ddof=1)/2,5))
