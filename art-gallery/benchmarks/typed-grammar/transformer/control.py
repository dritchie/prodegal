from pathlib import Path
import json, numpy as np
data=Path('data/tokens-v1')
root=Path('runs/graph15-v1/control')
root.mkdir(exist_ok=True)
rng=np.random.default_rng(72017)
with (root/'outputs.jsonl').open('w') as out:
    for file in json.loads((data/'manifest.json').read_text())['files']:
        if file['split']!='train':continue
        ix=np.fromfile(data/(file['stem']+'.idx'),dtype='<u4').reshape(-1,3)
        a=np.memmap(data/(file['stem']+'.bin'),mode='r',dtype='<u2')
        for i,start,n in ix[rng.random(len(ix))<.004]:
            print(json.dumps(dict(temp=0,index=int(i),ids=a[start:start+n].tolist())),file=out)
