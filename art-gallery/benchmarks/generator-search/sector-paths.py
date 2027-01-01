"""Join keeper graphs by original id, not row order. Read only."""
import json, collections, importlib.util
from pathlib import Path
from keeper_data import atlas,graphs,online
spec=importlib.util.spec_from_file_location('survey',Path(__file__).with_name('sector-survey.py'))
survey=importlib.util.module_from_spec(spec)
spec.loader.exec_module(survey)
a,b,c=survey.tests(survey.read('keeper'))
tags={(r['study'],r['id']):hit for r,hit in zip(atlas,c)}
bank=json.loads((survey.root/'references/forest.json').read_text())
assert len(tags)==len(bank)
totals=collections.Counter()
stats={True:collections.Counter(),False:collections.Counter()}
def paths(g):
    kinds=set()
    def visit(i,tail=()):
        n=g[i]
        form=n['form']
        path=(form,)+tail
        kinds.add(path)
        if len(path)>=3:return
        for s in n['inputs'].values():
            if isinstance(s,str) and s.split('.')[0].isdigit():visit(int(s.split('.')[0]),path)
    for i in range(len(g)):visit(i)
    return kinds
i=0
for j,name in enumerate(['grammar_live','grammar_active','grammar_active2','grammar_active3']):
    survey.stop()
    for r in graphs(online/name,j):
        if (j,r['id']) not in tags:continue
        assert bank[i]==r['graph']
        p=paths(bank[i])
        hit=bool(tags[j,r['id']])
        stats[hit].update(p)
        forms=[t[0] for t in p if len(t)==1]
        for key in ['dihedral','rotate','hyperbolic','logPolar','relief','hybrid/','post/','wallpaper']:
            if any(key in f for f in forms):totals[key,hit]+=1
        if any('dihedral' in f or 'rotate' in f for f in forms):totals['either',hit]+=1
        if any(('fold',f) in p for f in ('applyPalette','glaze','iridescent')):totals['foldToColor',hit]+=1
        i+=1
assert i==len(bank)
print('verified',i,'graphs, detecting',int(c.sum()))
for key in sorted({k for k,hit in totals}):print(key,totals[key,True],totals[key,False])
for n in range(1,4):
    print([(k,h,stats[False][k]) for k,h in stats[True].most_common() if len(k)==n and h>=6 and (any('dihedral' in name or 'rotate' in name for name in k) or h/int(c.sum())>2*stats[False][k]/int((~c).sum()))][:14])
