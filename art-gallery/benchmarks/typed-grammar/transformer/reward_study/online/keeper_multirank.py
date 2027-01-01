# Appended to keeper_rank1.py by keeper_rank1.sh. No optimizer or training.
folders=['grammar_bench','grammar_active','grammar_active2','grammar_active3']
labs=[np.load(Path(f)/('labels.npz' if j else 'split.npz')) for j,f in enumerate(folders)]
tr=np.flatnonzero(np.concatenate([labs[0]['fold']!=0]+[z['source']!='test' for z in labs[1:]]))
idx=np.setdiff1d(tr,np.load('fits/linear-False.npz')['valid'])
assert len(idx)==18129
y=np.concatenate([l['y'] for l in labs])[idx].astype(bool)
s=stats['s'][idx]
hard=y&(s<0)
easy=y&(s>=1)
assert hard.sum()==1289 and easy.sum()==256
h=stats['h'][idx].astype(float)
r=stats['r'][idx].astype(float)
# Appended to keeper_rank1.py. Spherical clustering on pooled MLP activations.
def unit(x):
    return x/np.maximum(np.linalg.norm(x,axis=1,keepdims=True),1e-12)
mu=h[~y].mean(0)
h-=mu
a=unit(h)
miss=a[hard]
rng=np.random.default_rng(1271)
def cluster(n):
    best=None
    for _ in range(8):
        c=miss[rng.choice(len(miss),n,replace=False)]
        for it in range(40):
            g=(miss@c.T).argmax(1)
            new=unit(np.stack([miss[g==j].mean(0) for j in range(n)]))
            if np.allclose(new,c):break
            c=new
        score=(miss@c.T).max(1).sum()
        if best is None or score>best[0]:best=score,c
    return best[1]
cov=h.T@h/len(h)
reg=np.eye(len(mu))*np.trace(cov)/len(mu)
scale=np.median(np.linalg.norm(r,axis=1))
settings=[]
recipes=[]
groups={}
for n in [3,6,12]:
    c=cluster(n)
    sim=a@c.T
    group=sim.argmax(1)
    groups[f'g{n}']=(unit(stats['h']-mu)@c.T).argmax(1)
    keys=[]
    values=[]
    for j in range(n):
        pos=hard&(group==j)
        assert pos.sum()>5
        # Local high-confidence donors and rejected neighbors, sorted by cosine.
        def neighbors(mask,count):
            ii=np.flatnonzero(mask)
            return ii[np.argsort(sim[ii,j])[-count:]]
        donors=neighbors(easy,max(16,256//n))
        rejected=neighbors((~y)&(s<0)&(s>-3),max(100,1800//n))
        keys.append([h[pos].mean(0),h[pos].mean(0)-h[rejected].mean(0)])
        values.append(r[donors].mean(0)-r[pos].mean(0))
    V=unit(np.stack(values))
    for kind,K in enumerate(np.array(keys).transpose(1,0,2)):
        for white in [False,True]:
            k=np.linalg.solve(cov+reg,K.T).T if white else K
            k=k/np.std(h@k.T,axis=0)[:,None]
            b=-mu@k.T
            norm=np.sqrt(np.mean(np.sum(((h@k.T)@V)**2,axis=1)))
            recipes.append((k,b,V*scale/norm))
            for gain in [-.1,.05,.15]:
                settings.append((len(recipes)-1,n,kind,int(white),gain))
def tensor(x):return torch.tensor(np.array(x),device='cuda',dtype=torch.float32)
ops=[tuple(tensor(t) for t in recipe) for recipe in recipes]
def evaluate(u):
    hidden,res,base=features(u)
    scores=[]
    for K,B,V in ops:
        change=F.linear(hidden,K,B)@V
        for gain in [-.1,.05,.15]:
            scores.append(F.normalize(model.post_layernorm(res+gain*change).mean(1),dim=1)@head-base)
    return torch.stack(scores,1).cpu().numpy()
def check(u,d):
    layer=model.encoder.layers[-1].mlp.fc2
    W,b=layer.weight.clone(),layer.bias.clone()
    base=features(u)[2]
    for i,(j,_,_,_,gain) in enumerate(settings):
        K,B,V=ops[j]
        layer.weight.copy_(W+gain*(V.T@K))
        layer.bias.copy_(b+gain*(B@V))
        np.testing.assert_allclose((features(u)[2]-base).cpu().numpy(),d[:,i],atol=.0001)
    layer.weight.copy_(W)
    layer.bias.copy_(b)
export={f'{name}{j}':t.cpu().numpy() for j,op in enumerate(ops) for name,t in zip('KBV',op)}
digest=hashlib.sha256(b''.join(t.tobytes() for t in export.values())+repr(settings).encode()).hexdigest()[:16]
cache=Path('multirank-'+digest)
cache.mkdir(exist_ok=True)
rows=[]
for n,(p,names,x) in enumerate(shards()):
    path=cache/f'{n}.npy'
    if not path.exists():
        parts=[]
        for u in batches(p,names):
            d=evaluate(u)
            if n==0 and not parts:check(u[:4],d[:4])
            parts.append(d)
        result=np.concatenate(parts)
        assert np.isfinite(result).all()
        np.save(cache/'tmp.npy',result)
        (cache/'tmp.npy').replace(path)
    if n%10==0:print('edits',n,file=sys.stderr,flush=True)
    rows.append(np.load(path))
np.savez(sys.stdout.buffer,d=np.concatenate(rows),settings=settings,s=stats['s'],**groups,**export)
