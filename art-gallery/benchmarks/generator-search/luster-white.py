"""Check complete loss of detail to white in the two native sets."""
from pathlib import Path
from PIL import Image
import numpy as np
from statistics import median
import json

root=Path('../../dist/atelier/runs')
def sheet(folder):
    white=[]
    for i in range(64):
        if (root/'STOP').exists():
            raise SystemExit(2)
        with Image.open(root/f'{folder}/{i:02}.png') as im:
            assert im.size==(900,900)
            white.append(float((np.asarray(im.convert('RGB')).min(2)==255).mean()))
    return white

a,b=[sheet(k) for k in ('quillPale','quillSoft')]
for x in [a,b]:
    print('median',median(x),'mean',sum(x)/len(x),'above 10%',sum(k>.1 for k in x),'worst',max(x))
    print(sorted(range(64),key=lambda i:-x[i])[:8])
print('decrease',sum(v>t for v,t in zip(a,b)),'increase',sum(v<t for v,t in zip(a,b)))
path=root/'luster'/'white.json'
path.with_suffix('.tmp').write_text(json.dumps([a,b]))
path.with_suffix('.tmp').replace(path)
