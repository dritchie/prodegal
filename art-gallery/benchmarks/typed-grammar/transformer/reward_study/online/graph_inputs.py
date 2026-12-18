"""Align exact generated tokens to the cumulative TIPS feature rows."""
from pathlib import Path
import numpy as np,json,subprocess,shlex,hashlib,io
base=Path('online')
d=base/'feedback'
read=lambda p:json.loads(p.read_text())
studies=[f'round{i}' for i in range(7)]+[s['study'] for s in read(d/'report.json')['studies']]
cache={}
seq=[]
keys=[]
for study in studies:
    folder=base/study
    for g in read(folder/'plan.json'):
        for k in g.get('files',g.get('images')):
            f=folder/k
            if study=='round0' or f.parent.name=='anchors':
                keys.append(f.name)
                continue
            b,i=f.name.rsplit('-',1)
            path=f.parent/(('batch-' if study.startswith('round') else '')+b+'.json')
            if path not in cache:cache[path]=read(path)['ids']
            ids=cache[path][int(i)]
            key=hashlib.sha256(json.dumps(ids).encode()).hexdigest()
            seq.append(dict(id=key,ids=ids))
            keys.append(key)
assert len(keys)==len(np.load(d/'train.npy'))
prior=np.load('models163/graphs.npz')
idx={k:i for i,k in enumerate(prior['ids'])}
print(len(seq),len(keys),[k for k in keys if len(k)!=64 and k not in idx],flush=True)
stream=d/'encoded.npz'
if not stream.exists() or np.load(stream)['ids'].tolist()!=[r['id'] for r in seq]:
    code=Path('graph_features.py').read_text()
    cmd='cd prodegal && PYTHONPATH=tools/quant-packages:src/rloo.rWm79o envs/title-lora/bin/python -c '+shlex.quote("exec(bytes.fromhex("+repr(code.encode().hex())+"))")+' --stream'
    raw=subprocess.check_output(['python3','../../../title-lora/cuda/remote.py',cmd],input=json.dumps(seq).encode())
    assert np.load(io.BytesIO(raw))['ids'].tolist()==[r['id'] for r in seq]
    stream.write_bytes(raw)
z=np.load(stream)
offset=len(idx)
idx.update({k:offset+i for i,k in enumerate(z['ids'])})
order=np.array([idx.get(k,-1) for k in keys])
assert (order[160:]>=0).all()
np.savez(d/'graph-input.npz',valid=order>=0,**{k:np.concatenate([prior[k],z[k]])[order] for k in ('x','counts')})
