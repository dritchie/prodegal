"""Train a 64-D preference embedding. Shared prelude and DINO rows in keeper_embedding.sh."""
assert json.loads(cfg.read_text())==config
# Five taps per backbone and one DINO view. Center on construction images only.
u=torch.cat([T(x).reshape(-1,10,768)*math.sqrt(10),di[:,None]],1)
mu=u[train].mean(0)
X=F.normalize(u-mu,dim=2)
del u
dump(run/'target.npz',mean=mu.cpu().numpy(),dino_hash=hashlib.sha256(di.cpu().numpy().tobytes()).hexdigest())
class Preference(nn.Module):
    def __init__(self):
        super().__init__()
        self.P=nn.Parameter(torch.randn(11,768,48)/math.sqrt(768))
        self.mixer=nn.Sequential(nn.LayerNorm(528),nn.Linear(528,192),nn.GELU(),nn.Dropout(.25),nn.Linear(192,64))
        self.head=nn.Linear(64,1)
    def forward(self,x):
        x=F.dropout(x,.2,self.training)
        h=torch.einsum('bkd,kdr->bkr',x,self.P)
        if self.training:h=h*F.dropout(torch.ones_like(h[:,:,:1]),.18,True)
        z=F.normalize(self.mixer(h.flatten(1)),dim=1)
        return z,8*self.head(z).flatten()
def contrast(z,labels,style,mode):
    # Two independent feature-dropout views of each image.
    n=len(labels)
    same=labels[:,None]==labels
    diag=torch.eye(n,device='cuda',dtype=torch.bool)
    if mode=='class':
        target=same.float().masked_fill(diag,0)
        target=target/target.sum(1,keepdim=True)
    else:
        # Retain local structure: favor visually similar examples sharing the vote.
        target=(style@style.T/.075).masked_fill(diag|~same,-1e4).softmax(1)
    sim=(z@z.T/.15).masked_fill(diag,-1e4)
    return -(target*sim.log_softmax(1)).sum(1).mean()
focus=train[s[train]<-1] if globals().get('hard_only',False) else train
pos=focus[y[focus]]
neg=focus[~y[focus]]
def neighbors(z):
    keys=z[train].T.contiguous()
    return np.concatenate([train[(z[q]@keys).topk(10,dim=1).indices.cpu().numpy()] for q in np.array_split(ev,40)])
base=F.normalize(X.flatten(1),dim=1)
out=dict(ev=ev,s=s[ev],frozen=neighbors(base))
for method in (['bce','preserve'] if globals().get('hard_only',False) else ['bce','class','local']):
    emb=[]
    logits=[]
    for seed in [0,1,2]:
        name=f'{method}-{seed}'
        torch.manual_seed(927+seed)
        net=Preference().cuda()
        opt=torch.optim.AdamW(net.parameters(),lr=.00065,weight_decay=.05)
        if name not in state['done']:
            for i in range(begin(name,net,opt),320):
                rng=np.random.default_rng(927+seed*10000+i)
                ii=np.r_[rng.choice(pos,64,replace=False),rng.choice(neg,192,replace=False)]
                ii=np.tile(ii,2)
                t=T(y[ii])
                z,pred=net(X[ii])
                L=F.binary_cross_entropy_with_logits(pred,t)
                if method=='preserve':
                    # Match pairwise cosine geometry while keeping the local preference loss.
                    prior=base[ii]
                    L=L+.15*contrast(z,t,prior,'local')+2*(z@z.T-prior@prior.T).square().mean()
                elif method!='bce':L=L+.25*contrast(z,t,base[ii],method)
                opt.zero_grad()
                L.backward()
                nn.utils.clip_grad_norm_(net.parameters(),2.,error_if_nonfinite=True)
                opt.step()
                if (i+1)%80==0:snap(net,opt,i+1)
            with torch.no_grad():ref=net.eval()(X[ev[:32]])
            finish(name)
        else:ref=None
        ck=load()['done'][name]
        assert ck['step']==320
        fresh=Preference().cuda().eval()
        fresh.load_state_dict(ck['weights'])
        torch.optim.AdamW(fresh.parameters()).load_state_dict(ck['optimizer'])
        with torch.no_grad():
            if ref is not None:torch.testing.assert_close(fresh(X[ev[:32]]),ref)
            z,pred=map(torch.cat,zip(*(fresh(v) for v in X.split(512))))
            assert torch.isfinite(pred).all()
            emb.append(z)
            logits.append(pred[ev].cpu().numpy())
        print(name,'restored',flush=True)
    # Concatenating unit vectors averages cosine similarities without axis alignment.
    out[method]=np.stack(logits)
    out[method+'_nn']=neighbors(F.normalize(torch.cat(emb,1),dim=1))
dump(run/'results.npz',**out)
