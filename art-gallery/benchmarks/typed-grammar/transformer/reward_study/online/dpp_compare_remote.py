"""Read-only export of rendered rollout token sequences and matched batch distances."""
import json,numpy as np,gzip,sys
from pathlib import Path
end=int(sys.argv[1]) if len(sys.argv)>1 else None
with gzip.GzipFile(fileobj=sys.stdout.buffer,mode='wb',compresslevel=1) as f:
    for run in ([f'keeper-floor-{end}'] if end else ('keeper-e10.v3-1250','keeper-dpp-1250')):
        root=Path('runs')/run
        for i in range((end or 1250)-250,end or 1250):
            b=json.loads((root/f'batch-{i}.json').read_text())
            z=np.load(root/f'features-{i}.npz')
            v=z['sig']
            m=v@v.T
            np.fill_diagonal(m,-1)
            nn=1-np.partition(m,-5,axis=1)[:,-5:].mean(1)
            seq=[b['ids'][k] for k in z['valid']]
            assert all(b['rows'][k]['stage']=='rendered' for k in z['valid'])
            f.write((json.dumps([run,i,float(nn.mean()),seq],separators=(',',':'))+'\n').encode())
