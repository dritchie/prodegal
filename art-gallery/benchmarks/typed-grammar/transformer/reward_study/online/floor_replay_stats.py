"""Compare actual policy advantages in the same 250 training batches."""
from keeper_versions import d,out,save,read
import numpy as np,json
p=d/'dpp'
b=[json.loads(r) for r in (p/'floor-replay.jsonl').read_text().splitlines()]
g=read(p/'floor-patterns.json')
assert len(b)==len(g)==250 and all(x['step']==r['step'] and len(x['nodes'])==r['n'] for x,r in zip(b,g))
ops=[set(s) for r in g for s in r['ops']]
disk=np.concatenate([r['isDisk'] for r in g]).astype(bool)
flags={k:np.array([k in s for s in ops]) for k in set.union(*ops)}
flags.update(disk=disk,ordinary_only=flags['relief']&~flags['cross_relief'],both=flags['relief']&flags['cross_relief'])
def cat(k):return np.concatenate([x[k] for x in b],axis=-1)
q=cat('q');nodes=cat('nodes');adv=cat('adv');gain=cat('gain')
top=np.concatenate([np.argsort(np.argsort(-np.array(x['adv']),axis=1),axis=1)<13 for x in b],axis=1)
print(len(nodes))
summary=[]
for i in range(3):
    r=[q[i].mean(),adv[i].std(),gain[i].std(),np.corrcoef(adv[i],adv[0])[0,1],top[i,top[0]].mean(),nodes[top[i]].mean(),np.mean((adv[i]>0)!=(adv[0]>0))]
    print(np.round(r,4));summary.append(r)
stats=[]
for k,h in flags.items():
    if not .02<h.mean()<.98:continue
    gap=(adv[:,h].mean(1)-adv[:,~h].mean(1))/adv.std(1)
    share=top[:,h].sum(1)/top.sum(1)
    stats.append([k,h.mean(),*gap,*share])
stats.sort(key=lambda r:-abs(r[4]-r[2]))
for i,r in enumerate(stats):
    if i<8 or r[0] in ['disk','map_wallpaper','cross_relief','relief','ordinary_only','both','bloom']:print(r[0],np.round(r[1:],3))
save(out/'floor-replay.json',dict(summary=summary,stats=stats,n=len(nodes)))
