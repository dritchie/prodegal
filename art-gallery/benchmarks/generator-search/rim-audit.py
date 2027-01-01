"""Read-only checks on the 32-key comparison of two changed positions."""
import json
from pathlib import Path
from collections import Counter

root=Path('../../dist/atelier/runs')
colors=Path('favorite-study/20270101/color-scale')

def read(path):
    return json.loads(path.read_text())

keys=[read(root/'rim'/f'key-{i}.json') for i in range(32)]
assert [k['key'] for k in keys]==list(range(210384,210416))
assert all(k['unchanged']==62 and len(set(k['positions']))==2 for k in keys)
print('Unchanged',sum(k['unchanged'] for k in keys))
order=[pair['first'] for pair in read(root/'rim/pairs.json')]
reviews=read(root/'rim/votes.json')
assert len(order)==64 and len(reviews)==2
for x in reviews:
    assert len(x['choices'])==64 and set(x['choices'])<=set('AB-')
    assert set(x['novel'])<=set(x['strong'])
for version,folder in enumerate(['rimOld','rimNew']):
    entries=[read(root/folder/f'{i:02}.json') for i in range(64)]
    assert len({tuple(g['colorPalette']['latents']) for g in entries})==64
    for j in (0,1):
        rows=range(j,64,2)
        kind=Counter()
        counts=Counter()
        anchors=Counter()
        for i in rows:
            g=entries[i]['lineage']
            k=g['experiment']
            assert k==(['counterchange','panes' if keys[i//2]['key']%2 else 'bough'],['continent','tidal'])[version][j]
            kind[k]+=1
            if version:anchors[g['parents'][0]]+=1
            sample=read(colors/folder/f'{i}.json')
            for key in ('pixel','block'):
                counts[key]+=sample[key]>=.05
            side=order[i] if not version else ('A' if order[i]=='B' else 'B')
            counts['wins']+=all(v['choices'][i]==side for v in reviews)
            index=f'{i:02}'+side
            for name in ['strong','novel']:
                counts[name]+=all(index in v[name] for v in reviews)
                counts['points']+=sum(index in v[name] for v in reviews)
        print(folder,dict(kind),dict(counts),'anchors',len(anchors))
