"""Endymion. Independent temperature-one batches, no learned aesthetic scoring."""
import json,subprocess,sys,torch,gzip
from rl_policy import load,sample,BATCH,BASE
assert str(BASE)=='runs/graph15-e10/latest.pt' and BATCH==128
model,cfg,vocab=load()
BATCH=64
for b in range(int(sys.argv[1]),int(sys.argv[2])):
    seed=6301200+b
    torch.manual_seed(seed)
    ids=sample(model,cfg,vocab,BATCH)
    payload=[dict(ids=x,index=145000000+b*BATCH+i,temp=1) for i,x in enumerate(ids)]
    rows=json.loads(subprocess.check_output(['node','src/rloo.rWm79o/evaluate.mjs','rollout'],input=(json.dumps(payload)+'\n').encode()))
    assert len(rows)==BATCH
    for r,q in zip(rows,payload):
        assert r['index']==q['index']
        r['ids']=q['ids']
    blob=gzip.compress(json.dumps(dict(seed=seed,rows=rows),separators=(',',':')).encode(),compresslevel=2,mtime=0)
    sys.stdout.buffer.write(len(blob).to_bytes(8,'big')+blob)
    sys.stdout.buffer.flush()
