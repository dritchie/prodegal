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
# Match passes to missed keepers by original score, with replacement.
neg=np.flatnonzero(~y)
neg=neg[np.argsort(s[neg])]
j=np.clip(np.searchsorted(s[neg],s[hard]),1,len(neg)-1)
matched=neg[j-(abs(s[neg[j-1]]-s[hard])<abs(s[neg[j]]-s[hard])).astype(int)]
mu=h[~y].mean(0)
h-=mu
cov=h.T@h/len(h)
contrasts=np.stack([h[hard].mean(0)-h[e].mean(0) for e in [easy,matched]],1)
whitened=np.linalg.solve(cov+np.eye(len(mu))*np.trace(cov)/len(mu),contrasts)
keys=np.concatenate([contrasts,whitened],1)
keys/=np.std(h@keys,axis=0)
values=np.stack([r[easy].mean(0)-r[hard].mean(0),(head*model.post_layernorm.weight).cpu().numpy()])
values/=np.linalg.norm(values,axis=1,keepdims=True)
# Choose scale in units of the typical per-token residual norm.
scale=np.median(np.linalg.norm(r,axis=1))
# Follow-up: center between the two keeper groups and test both signs.
if pass_center:
    params=[(k,v,g) for k in range(4) for v in range(2) for g in [.025,.1,.3]]
else:
    mu=mu+.5*(h[hard].mean(0)+h[easy].mean(0))
    params=[(k,v,g) for k in range(4) for v in range(2) for g in [-.1,-.025,.025,.1]]
K=torch.tensor(keys.T.copy(),device='cuda',dtype=torch.float32)
B=torch.tensor(-mu@keys,device='cuda',dtype=torch.float32)
V=torch.tensor(values,device='cuda',dtype=torch.float32)
def evaluate(u):
    hidden,res,base=features(u)
    t=F.linear(hidden,K,B)
    scores=[]
    for k,v,g in params:
        last=res+t[:,:,k,None]*(V[v]*float(scale*g))
        scores.append(F.normalize(model.post_layernorm(last).mean(1),dim=1)@head-base)
    return torch.stack(scores,1).cpu().numpy()
def check(u,d):
    layer=model.encoder.layers[-1].mlp.fc2
    W,b=layer.weight.clone(),layer.bias.clone()
    base=features(u)[2]
    for i,(k,v,g) in enumerate(params):
        value=V[v]*float(scale*g)
        layer.weight.copy_(W+torch.outer(value,K[k]))
        layer.bias.copy_(b+value*B[k])
        actual=features(u)[2]-base
        np.testing.assert_allclose(actual.cpu().numpy(),d[:,i],atol=.0001)
    layer.weight.copy_(W)
    layer.bias.copy_(b)
digest=hashlib.sha256(B.cpu().numpy().tobytes()+K.cpu().numpy().tobytes()+V.cpu().numpy().tobytes()+repr((scale,params)).encode()).hexdigest()[:16]
cache=Path('rank1-'+digest)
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
np.savez(sys.stdout.buffer,d=np.concatenate(rows),params=params,K=K.cpu().numpy(),B=B.cpu().numpy(),V=V.cpu().numpy(),scale=scale,err=stats['err'],s=stats['s'])
