"""Forward-only replay against later ballots, including both verdicts and both policies."""
import numpy as np
from keeper_versions import d,out,root,read,save,floor_scores,evaluate
from keeper_retro import records

def uncertainty(y, first, second):
    ix=np.random.default_rng(1750).integers(len(y),size=(3000,len(y)))
    def ap(s):
        v=y[ix][np.arange(len(ix))[:,None],np.argsort(-s[ix],axis=1)]
        return (v*np.cumsum(v,axis=1)/np.arange(1,len(y)+1)).sum(1)/v.sum(1)
    return np.quantile(ap(second)-ap(first),[.025,.975]).tolist()

def run():
    results={}
    prior=set(read(d/'votes.json')['hashes'])
    for old in [250,500,750,1000,2500,1250]:
        prior.update(r[4] for r in records(old))
    for step in [1250,1500,1750,3620]:
        rows=list(records(step,floor=True))
        x=np.array([r[1] for r in rows],float)
        y=np.array([r[2] for r in rows],float)
        mask=np.array([r[3]==step for r in rows])
        fresh=np.array([r[4] not in prior for r in rows])
        prior.update(r[4] for r in rows)
        models=floor_scores(x,step)
        frozen=np.load(d/f'eval-floor{step}/floor-scores.npz')
        assert list(frozen['hashes'])==[r[4] for r in rows]
        for k,v in zip(frozen['names'],frozen['logits']):
            np.testing.assert_allclose(models[k],v,atol=1e-6)
        y=y[fresh];mask=mask[fresh]
        models={k:v[fresh] for k,v in models.items()}
        group={}
        for name,v in models.items():
            if not name.startswith(('through-1000','through-2500','Original DPP','Floor')):continue
            stats=[evaluate(y[m],v[m]) for m in (mask,~mask,np.ones(len(y),bool))]
            if name.startswith('Floor'):
                ref=models['Original DPP 1250 '+name.split()[-1]]
                stats.append(uncertainty(y[mask],ref[mask],v[mask]))
                stats.append(uncertainty(y[mask],models["Floor 1750 MoE" if step==3620 else "through-1000 linear"][mask],v[mask]))
                if name.endswith('MoE'):
                    stats.append(uncertainty(y[mask],models[name.replace('MoE','linear')][mask],v[mask]))
            group[name]=stats
            print(step,name,*np.round([stats[0][k] for k in ['ap','auc','loss','expected']]+[stats[2]['ap']],4),stats[3:] or '')
        results[str(step)]=group
    counts={}
    for step in [1250,1500,1750,3620]:
        path=root/f'floor-{step}'
        if not (path/'cv.json').exists():continue
        a=np.load(path/'split.npz')
        m=a['fold']!=0
        cv=read(path/'cv.json')
        counts[str(step)]=[int(m.sum()),int(a['y'][m].sum()),read(path/'linear.json')['reg'],cv['grid'][cv['best']-1]]
    save(out/'floor-heads.json',dict(results=results,counts=counts))

if __name__=='__main__':run()
