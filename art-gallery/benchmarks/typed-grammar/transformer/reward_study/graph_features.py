"""Frozen epoch-10 graph pooling, with the exact original rollout tokens."""
import sys, io, torch, json, numpy as np
from pathlib import Path
from rl_policy import load
from torch.nn.functional import layer_norm
d=Path('runs/selection85')
model,cfg,vocab=load()
ops=len(vocab['ops'])
stream="--stream" in sys.argv
rows=json.load(sys.stdin) if stream else [r for f in sorted(d.glob('?-??.json')) for r in json.loads(f.read_text())]
assert (stream or len(rows)==20000) and all(r['ids'][0]==1 and r['ids'][-1]==2 for r in rows)
order=np.argsort([len(r['ids']) for r in rows])
blocks=[]
with torch.inference_mode(),torch.autocast('cuda',dtype=torch.bfloat16):
    for pos in range(0,len(rows),24):
        seqs=[rows[i]['ids'] for i in order[pos:pos+24]]
        length=torch.tensor([len(s) for s in seqs],device='cuda')
        tokens=torch.nn.utils.rnn.pad_sequence([torch.tensor(s) for s in seqs],batch_first=True).cuda()
        n=tokens.shape[1]
        valid=tokens>2
        nodes=(tokens>=32)&(tokens<32+ops)
        assert stream or nodes.sum(1).tolist()==[rows[i]['n']+rows[i]['dead'] for i in order[pos:pos+24]]
        x=model.embed(tokens).bfloat16()
        pooled=[]
        for j,layer in enumerate(model.blocks,1):
            x=layer(x,model.c[:,:n].to(x.dtype),model.s[:,:n].to(x.dtype),None,0)
            if j in (4,8):
                h=model.final(x.float()) if j==8 else layer_norm(x.float(),(384,))
                for mask in [valid,nodes]:
                    pooled.append((h*mask[:,:,None]).sum(1)/mask.sum(1,keepdims=True))
                pooled.append(h[torch.arange(len(seqs)),length-2])
        blocks.append(torch.stack(pooled,1).cpu().numpy())
        if not stream and pos%2400==0:print(pos,flush=True)
x=np.concatenate(blocks)[np.argsort(order)]
assert np.isfinite(x).all()
counts=np.array([np.bincount(r['ids'],minlength=2048)[32:32+ops] for r in rows])
buf=io.BytesIO()
np.savez_compressed(buf if stream else 'runs/probe122/graphs.npz',ids=[r['id'] for r in rows],x=x.astype('f2'),counts=counts)

if stream:sys.stdout.buffer.write(buf.getvalue())
