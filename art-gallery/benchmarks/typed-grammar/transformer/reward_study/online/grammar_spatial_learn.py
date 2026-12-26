"""Attention and local convolutional adapters on frozen spatial features."""
from grammar_spatial_fit import *

def project(j,tr):
    # Patch PCA is refitted in each training fold. Sample 8 tokens per training image.
    features=[];params={}
    for name,side in [('tips',32),('sig',14)]:
        samples=[]
        rng=np.random.default_rng(397)
        def read(k):return torch.load(f'patches/{k:03}.pt',weights_only=True,mmap=True)[name]
        for k in range(48):
            v=read(k)
            ix=np.where(tr[k*256:k*256+len(v)])[0]
            samples.append(v[ix[:,None],rng.integers(side*side,size=(len(ix),8))].reshape(-1,768))
        a=torch.cat(samples).cuda().float()
        c=a.mean(0);a-=c
        e,V=torch.linalg.eigh((a.T@a/len(a)).double())
        W=(V[:,-64:]/e[-64:].clamp_min(1e-5).sqrt()).float()
        params[name]=(c.cpu(),W.cpu())
        feat=torch.empty((len(y),side*side,64),device='cuda',dtype=torch.float16)
        for k in range(48):
            v=read(k).cuda()
            for i in range(0,len(v),64):
                part=v[i:i+64]
                start=k*256+i
                feat[start:start+len(part)]=((part.float()-c)@W).clamp(-10,10).half()
        features.append(feat)
    torch.save(params,R/f'pca-{j}.pt')
    return features

class Branch(nn.Module):
    def __init__(self,kind,side,width):
        super().__init__()
        self.kind=kind;self.side=side
        xy=torch.linspace(-1,1,side)
        u,v=torch.meshgrid(xy,xy,indexing='ij')
        self.register_buffer('coords',torch.stack((u,v,u*v,u*u,v*v),-1).view(1,-1,5).half())
        self.down=nn.Linear(69,width)
        if kind=='attention':
            self.gate=nn.Linear(width,4)
            self.value=nn.Linear(width,4)
        else:
            self.local=nn.Conv2d(width,width,3,padding=1)
            self.value=nn.Linear(width,1)
    def forward(self,x):
        a=F.gelu(self.down(torch.cat((x,self.coords.expand(len(x),-1,-1)),2)))
        if self.kind=='attention':
            return (self.gate(a).softmax(1)*self.value(a)).sum(1)
        h=a.reshape(len(a),self.side,self.side,-1).permute(0,3,1,2)
        h=F.gelu(self.local(h)).permute(0,2,3,1)
        return self.value(h).flatten(1).reshape(len(h),self.side,self.side).view(len(h),2,self.side//2,2,self.side//2).mean((2,4)).flatten(1)

class Head(nn.Module):
    def __init__(self,kind,width):
        super().__init__()
        self.a=Branch(kind,32,width);self.b=Branch(kind,14,width)
        self.out=nn.Sequential(nn.Dropout(.15),nn.Linear(8,1))
        nn.init.zeros_(self.out[-1].bias)
    def forward(self,x,z):
        return self.out(torch.cat((self.a(x),self.b(z)),1)).flatten().float()

def learn(j,features,kind,width,seed,train,test,skip):
    tag=f'{kind}_{width}_{seed}-{j}'
    path=R/(tag+'.npz')
    if path.exists():return
    torch.manual_seed(seed)
    model=Head(kind,width).cuda()
    opt=torch.optim.AdamW(model.parameters(),lr=.003,weight_decay=.03,fused=True)
    labels=torch.tensor(y,dtype=torch.float32,device='cuda')
    def predict(idx):
        with torch.autocast('cuda',dtype=torch.bfloat16):
            return skip[idx]+model(features[0][idx],features[1][idx])
    scores=[];losses=[];states=[]
    for epoch in range(12):
        model.train()
        for idx in train[torch.randperm(len(train),device='cuda')].split(192):
            opt.zero_grad(set_to_none=True)
            loss=F.binary_cross_entropy_with_logits(predict(idx),labels[idx])
            loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(),1.)
            opt.step()
        model.eval()
        with torch.no_grad():
            scores.append(torch.cat([predict(idx) for idx in test.split(256)]).cpu().numpy())
            if j==0:
                states.append({k:v.cpu() for k,v in model.state_dict().items()})
                if epoch in [0,3,7,11]:
                    t=torch.cat([predict(idx) for idx in train.split(256)])
                    losses.append(F.binary_cross_entropy_with_logits(t,labels[train]).item())
    if j==0:torch.save(states,R/(tag+'.pt'))
    assert np.isfinite(scores).all()
    save(path,s=scores,losses=losses)
    print(tag,time.ctime(),flush=True)
if __name__=='__main__':
    while not (R/'global.pt').exists():time.sleep(2)
    x=torch.load(R/'global.pt',weights_only=True,mmap=True)[0]
    w=np.load('skip.npz')
    for j in [1,2,3,4,0]:
        todo=[(kind,width,seed) for kind in ['attention','adapter'] for width in (16,32) for seed in (132,265,398)
            if not (R/f'{kind}_{width}_{seed}-{j}.npz').exists()]
        if not todo:continue
        tr=(f!=0)&(f!=j)
        features=project(j,tr)
        train=torch.tensor(np.flatnonzero(tr),device='cuda')
        test=torch.tensor(np.flatnonzero(f==j),device='cuda')
        skip=(x.double()@torch.from_numpy(w['w'][j])+w['b'][j]).float().cuda()
        save(R/f'skip-{j}.npz',s=skip[test].cpu().numpy())
        for args in todo:learn(j,features,*args,train,test,skip)
        del features
