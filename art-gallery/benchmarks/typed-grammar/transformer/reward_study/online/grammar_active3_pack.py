import grammar_pack as p
from pathlib import Path
import json
p.root=Path('grammar_active3')
p.images=p.images.parent/'active3-live'
if __name__=='__main__':
    v=json.loads((p.root/'ballot5000.json').read_bytes())
    items=list(zip(v['viewed'],v['hashes']))
    assert len(items)==5000
    with p.ProcessPoolExecutor(6) as pool:
        for j,_ in enumerate(pool.map(p.pack,enumerate(items[i:i+256] for i in range(0,len(items),256)))):print(j,flush=True)
