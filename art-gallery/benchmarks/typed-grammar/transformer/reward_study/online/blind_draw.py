"""Evaluation only. Run alongside round.py and head.npz on Endymion."""
import sys,hashlib
# probe_extract handles command-line arguments at import time.
arguments=sys.argv[1:]
sys.argv[1:]=[]
from round import Online,load,out,sample,BATCH,torch,json,np,Image

sys.argv[1:]=arguments
target=int(sys.argv[1]) if len(sys.argv)>1 else 275
checkpoint=sys.argv[2] if len(sys.argv)>2 else {275:'online06.vw74MP',525:'online07.khXMg4'}[target]
offset={275:0,525:10000}.get(target,100000+100*target)
# Optional start and exclusive end for extra batches.
batches=range(3) if len(sys.argv)<4 else range(int(sys.argv[3]),int(sys.argv[4]) if len(sys.argv)>4 else int(sys.argv[3])+1)
if len(sys.argv)>=4 and not 3<=batches.start<batches.stop<=min(100,target):
    raise ValueError('Extra batch outside reserved seed range')
model,cfg,vocab=load()
model.eval()
sc=Online()
try:
    for policy in (0,target):
        if policy:
            state=torch.load(f'runs/{checkpoint}/policy-{target}.pt',map_location='cpu',weights_only=True)
            assert state['step']==policy
            model.load_state_dict(state['model'])
        for b in batches:
            if (out/f"{policy}-{b}.npz").exists():continue
            seed=728100+offset+policy+b
            torch.manual_seed(seed)
            ids=sample(model,cfg,vocab,BATCH)
            start=20000000+100*offset+(policy+b)*BATCH
            rows,valid,sig,tips,pix=sc.score(ids,start)
            key=f'{policy}-{b}'
            for i in valid:
                Image.fromarray(pix[i]).save(out/f'{key}-{i}.webp',lossless=True,method=1)
            (out/f'{key}.json').write_text(json.dumps(dict(ids=ids,valid=valid,seed=seed,start=start)))
            np.savez(out/f'{key}.npz',valid=valid,sig=sig.numpy(),tips=tips.numpy(),
                     hashes=[hashlib.sha256(pix[i].tobytes()).hexdigest()[:20] for i in valid])
            print(key,len(valid),flush=True)
finally:
    sc.close()
