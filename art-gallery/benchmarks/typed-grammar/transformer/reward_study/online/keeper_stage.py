"""Freeze undercovered targets and build a prefix-aware copy of the frozen sampler."""
from pathlib import Path
import json
import sys,shutil
from keeper_targets import targets
step=int(sys.argv[1]) if len(sys.argv)>1 else 750
d=Path(f'online/keeper{step}')
d.mkdir(exist_ok=True)
root=Path('../../../../dist/graph-training/rloo')
read=lambda p:json.loads(p.read_text())
anchors=[]
if (root/f'online-keeper{step}/groups.json').exists():raise SystemExit('Already published')
rows=targets(root,d,step) if step!=750 else read(root/'keepers750/data.json')['rows']
if step>=1250:
    from keeper_challenge import challenges
    rows+=challenges(root,d,step,rows)
for r in rows:
    if step==750 and r['percentile']>=.10:continue
    b=Path('online')/f"blind{r['step']}"
    i=r['group']-1
    group=read(root/f"online-blind{r['step']}/groups.json")[i]
    key=r['src'].replace('/detail/','/')[:-5]
    name=read(b/'plan.json')[i]['files'][group['images'].index(key)]
    batch,j=name.rsplit('-',1)
    ids=read(b/(batch+'.json'))['ids'][int(j)]
    anchors.append(dict(key=key,source=str(b/name),ids=ids,step=r['step'],group=r['group'],pct=r['percentile'],
        **{k:r[k] for k in ['challenge','style','trainingGroup','high','weight','heldout','excluded'] if k in r}))
assert len(anchors)==len({a['key'] for a in anchors})==(20 if step>=1250 else 10)
print([len(a['ids']) for a in anchors])
(d/'anchors.json').write_text(json.dumps(anchors))
s=Path('../rl_policy.py').read_text().split('if __name__')[0]
s=s.replace('n=BATCH):','n=BATCH,prefix=None):').replace('    grammar = constraints.Batch',"""    if prefix is not None:
        assert len(prefix)==n and all(p[0]==1 and 2 not in p for p in prefix)
        forced=torch.full_like(buf,-1)
        for i,p in enumerate(prefix):forced[i,:len(p)]=torch.tensor(p,device='cuda')
    grammar = constraints.Batch""").replace('        buf[active,pos+1] = token',"""        if prefix is not None:
            f=forced[active,pos+1]
            token=torch.where(f>=0,f,token)
        buf[active,pos+1] = token""")
assert 'torch.where(f>=0' in s and 'prefix=None' in s
(d/'keeper_sample.py').write_text(s)

shutil.copy('online/keeper_draw.py',d)
