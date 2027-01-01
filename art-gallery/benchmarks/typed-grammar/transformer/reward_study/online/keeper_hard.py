"""Appended to the shared data/checkpoint prelude by keeper_hard.sh."""
assert json.loads(cfg.read_text())==config
ix=train[s[train]<-1]
assert len(ix)==15438 and y[ix].sum()==597
# Third view independent of the original head. Use identical row order to x.
di=[]
for f,l in zip(['grammar_bench','grammar_active','grammar_active2','grammar_active3'],labs):
    for i in range(0,len(l['ids']),256):
        di.append(np.load(Path(f)/f'{i//256:03}.npz')['di'])
for j in range(2):
    for i in range(0,1500,12):di.append(np.load(f'blind-{j}-{i}.npz')['di'])
di=np.concatenate(di)
di=F.normalize(T(di),dim=1)
assert len(di)==len(s)
def normalized(u):return F.normalize(u-u[ix].mean(0),dim=1)
D=normalized(di)
X=normalized(T(x))
Y=T(y[ix])
pos=Y.bool()
class Detector(nn.Module):
    def __init__(self,u,n):
        super().__init__()
        p=u[ix][pos]
        c=p[torch.randperm(len(p))[:n]]
        for _ in range(25):
            a=(p@c.T).argmax(1)
            c=F.normalize(F.one_hot(a,n).float().T@p,dim=1)
        self.register_buffer('centroids',c)
        self.shared=nn.Linear(u.shape[1],1,device='cuda')
        self.local=nn.Linear(u.shape[1],n,device='cuda')
        self.local.weight.data.zero_()
        self.local.bias.data.zero_()
        self.temp=nn.Parameter(T([8.]))
    def forward(self,u):
        sim=u@self.centroids.T
        g=(self.temp*sim).softmax(1)
        return self.shared(u).flatten()+(g*self.local(u)).sum(1),g
scores={}
for name,u,n in [('dino',D,6),('joint',X,6),('pooled',torch.cat([X,D],1)/math.sqrt(2),1),('mixed',torch.cat([X,D],1)/math.sqrt(2),6)]:
    torch.manual_seed(927)
    model=Detector(u,n)
    opt=torch.optim.AdamW(model.parameters(),lr=.025)
    if name not in state['done']:
        samples=u[ix]
        for i in range(begin(name,model,opt),120):
            opt.zero_grad()
            z,g=model(samples)
            # Balance classes while emphasizing the false positives in the upper tail.
            neg_loss=F.softplus(z[~pos])
            L=F.softplus(-z[pos]).mean()+.8*neg_loss.mean()+.2*neg_loss.topk(300).values.mean()
            L=L+.00015*(model.shared.weight.square().sum()+model.local.weight.square().sum())
            L.backward()
            nn.utils.clip_grad_norm_(model.parameters(),2,error_if_nonfinite=True)
            opt.step()
            if (i+1)%20==0:snap(model,opt,i+1)
        with torch.no_grad():reference=model(u[ev])[0].clone()
        finish(name)
    else:reference=None
    restored=load()['done'][name]
    assert restored['step']==120
    fresh=Detector(u,n)
    fresh.load_state_dict(restored['weights'])
    torch.optim.AdamW(fresh.parameters()).load_state_dict(restored['optimizer'])
    with torch.no_grad():
        z,g=fresh(u[ev])
        if reference is not None:torch.testing.assert_close(z,reference)
        assert torch.isfinite(z).all()
        scores[name]=z.cpu().numpy()
        print(name,'restored',restored['step'],'group sizes',torch.bincount(fresh(u[ix][pos])[1].argmax(1)).tolist(),flush=True)
dump(run/'results.npz',ev=ev,s=s[ev],**scores)
