"""Endymion inference only. Same constrained policy and renderer as a blind draw."""
import json,random
from pathlib import Path
import numpy as np,torch
import constraints
from keeper_sample import sample,load
from round import Online
d=Path(__file__).resolve().parent
anchors=json.loads((d/'anchors.json').read_text())
rng=random.Random(507502)
model,cfg,vocab=load()
step=int(d.name.removeprefix('keepers'))
state=torch.load(f'runs/fresh{step}.b2/policy-{step}.pt',map_location='cpu',weights_only=True)
assert state['step']==step
model.load_state_dict(state['model'])
torch.manual_seed(507502)

def mutate(ids):
    grammar=constraints.grammar(vocab)
    allowed=next(grammar)
    choices={}
    for j,t in enumerate(ids[1:-1],1):
        assert allowed[t]
        # Change scalar values, enum literals or seed tokens. Leave references and operations intact.
        if 277<=t<1277 or t>=1789:
            lo,hi=(277,1277) if t<1277 else (1789,1917) if t<1917 else (1917,2048)
            alt=[q for q in np.flatnonzero(allowed[lo:hi])+lo if q!=t]
            if alt:choices[j]=alt
        allowed=grammar.send(t)
    assert choices and allowed[2]
    seen=set()
    for _ in range(2000):
        seq=ids.copy()
        for j in rng.sample(list(choices),min(len(choices),rng.choice([1,2,3,5]))):
            seq[j]=int(rng.choice(choices[j]))
        if tuple(seq) in seen:continue
        check=constraints.grammar(vocab)
        ok=next(check)
        for t in seq[1:-1]:
            if not ok[t]:break
            ok=check.send(t)
        else:
            if ok[2]:
                seen.add(tuple(seq));yield seq
                if len(seen)==(48 if step>750 else 24):return
meta=[];prefix=[]
for i,a in enumerate(anchors):
    ids=a['ids']
    for m in mutate(ids):meta.append(dict(anchor=i,kind='mutation',ids=m))
    if a.get('challenge'):continue
    cuts=[j for j,t in enumerate(ids) if 32<=t<212 and j>=.5*len(ids)]
    assert cuts
    for j in range(32 if step>750 else 20):
        end=rng.choice(cuts)
        prefix.append((i,ids[:end]))
print('mutations',len(meta),flush=True)
for start in range(0,len(prefix),100):
    batch=prefix[start:start+100]
    out=sample(model,cfg,vocab,len(batch),[p for _,p in batch])
    for (i,p),seq in zip(batch,out,strict=True):
        assert seq[:len(p)]==p
        if seq[-1]==2 and seq!=anchors[i]['ids']:
            meta.append(dict(anchor=i,kind='completion',ids=seq,cut=len(p)))
    print('completed',start+len(batch),flush=True)
del model
torch.cuda.empty_cache()
sc=Online()
try:
    for start in range(0,len(meta),96):
        batch=meta[start:start+96]
        offset=56000000+start
        rows,valid,sig,tips,pix=sc.score([m['ids'] for m in batch],offset)
        data=[dict(batch[j],index=offset+j) for j in valid]
        import hashlib
        np.savez(d/f'c{start}.npz',sig=sig.numpy(),tips=tips.numpy(),keys=[hashlib.sha256(pix[j].tobytes()).hexdigest()[:20] for j in valid])
        (d/f'c{start}.json').write_text(json.dumps(data))
        print(start,len(valid),flush=True)
finally:sc.close()
(d/'done').touch()
