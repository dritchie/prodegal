"""Freeze Round 3 MoE scores on the archived native images."""
from grammar_variance_trace import *
from grammar_patches import tips,sig,mid
from PIL import Image
def predict(x,m):
    h=x-m['center']
    z=np.c_[h@m['basis'],np.ones(len(x))]*.15
    xx=np.c_[h,np.full(len(h),.1)]
    n=xx.shape[1]
    logits=[]
    for u in m['params']:
        gate,e=u[n:].reshape(2,17,4)
        p=z@gate;p=np.exp(p-p.max(1,keepdims=True));p/=p.sum(1,keepdims=True)
        logits.append(xx@u[:n]+(p*(z@e)).sum(1))
    return 1/(1+np.exp(-np.mean(logits,0)))
rows=json.loads((src/'draws.json').read_bytes())
emb=[];sigmean=[]
with torch.inference_mode():
    for i in range(0,256,12):
        imgs=[Image.open(src/r['image']).convert('RGB') for r in rows[i:i+12]]
        parts=[]
        for size in [448,224]:
            arr=np.stack([np.asarray(im.resize((size,size),Image.Resampling.BILINEAR)) for im in imgs])
            u=torch.from_numpy(arr).cuda().float().permute(0,3,1,2)/255
            mid.clear()
            v=tips(u)[2] if size==448 else sig(u*2-1).last_hidden_state
            parts.append(torch.stack([F.normalize(v.mean(1),dim=1),*mid],1))
        emb.append((torch.cat(parts,2).flatten(1)/math.sqrt(2)/math.sqrt(5)).cpu().numpy())
        sigmean.append(parts[1][:,0].cpu().numpy())
q=predict(np.concatenate(emb),np.load('active3/combo_moe10-0.npz'))
print(q.mean(),q.std(),q.max())
np.savez(d/'scores.npz',q=q,features=np.concatenate(sigmean),nodes=[len(r['ops']) for r in rows])
