# Appended to the shared driver, in a separate rolling run.
def light():
    X=T(x-center)
    S=T(s)
    Y=T(y[train])
    a=X[train]
    # Six style-specific binary detectors, with learned content-dependent mixture.
    class Specialists(nn.Module):
        def __init__(self):
            super().__init__()
            u=F.normalize(a[Y.bool()],dim=1)
            centers=u[torch.randperm(len(u))[:6]]
            for _ in range(20):
                labels=(u@centers.T).argmax(1)
                centers=F.normalize(F.one_hot(labels,6).float().T@u,dim=1)
            self.register_buffer('centers',centers)
            self.expert=nn.Linear(7680,6,device='cuda')
            self.gate=nn.Linear(6,6,device='cuda')
            self.gate.weight.data.copy_(torch.eye(6,device='cuda')*5)
            self.gate.bias.data.zero_()
        def forward(self,u):
            sim=F.normalize(u,dim=1)@self.centers.T
            g=self.gate(sim).softmax(1)
            preds=self.expert(u)
            return (g*preds).sum(1),preds,sim
    def fit(name,net,feat,lr):
        opt=torch.optim.AdamW(net.parameters(),lr=lr)
        for i in range(begin(name,net,opt),100):
            opt.zero_grad()
            if name=='experts':
                d,p,sim=net(feat[train])
                target=F.one_hot(sim.argmax(1),6)*Y[:,None]
                aux=F.binary_cross_entropy_with_logits(p,target,pos_weight=T([15.]))
            else:
                d=net(feat[train]).flatten()
                aux=0
            L=loss(S[train]+d,Y)+.12*d.square().mean()+.15*aux
            L.backward()
            nn.utils.clip_grad_norm_(net.parameters(),1.,error_if_nonfinite=True)
            opt.step()
            if (i+1)%20==0:
                snap(net,opt,i+1)
                print(name,i+1,L.item(),flush=True)
        net.load_state_dict(load()['weights'])
        opt.load_state_dict(load()['optimizer'])
        with torch.no_grad():
            out=net(feat[ev])
            delta=out[0] if name=='experts' else out.flatten()
            assert torch.isfinite(delta).all()
            dump(run/(name+'.npz'),d=delta.cpu().numpy())
        finish(name)
    if 'experts' not in state['done']:fit('experts',Specialists(),X,.016)
    # Derive bipolar TIPS/SigLIP directions from measurable image properties.
    if 'concept' not in state['done']:
        cache=run/'properties'
        cache.mkdir(exist_ok=True)
        prop=[]
        for i in range(0,len(train),128):
            file=cache/f'{i}.npz'
            if not file.exists():
                rgb=pixels(train[i:i+128],224)
                lum=(rgb*T([.2126,.7152,.0722])[None,:,None,None]).sum(1)
                small=F.avg_pool2d(lum,8)
                dx=lum.diff(dim=2)[:,:-1]
                dy=lum.diff(dim=1)[:,:,:-1]
                edge=(dx.square()+dy.square()).sqrt()
                def avg(t):return t.flatten(1).mean(1)
                # edge concentration, empty space, contrast, color, rhythm, symmetry
                patch=F.avg_pool2d(edge,14)
                q=torch.stack([avg(lum),lum.flatten(1).std(1),avg(rgb.amax(1)-rgb.amin(1)),
                    avg(rgb[:,0]-rgb[:,2]),avg(edge),patch.flatten(1).std(1)/(avg(edge)+.001),
                    avg((patch<.012).float()),small.flatten(1).std(1)/(lum.flatten(1).std(1)+.001),
                    avg((lum-lum.flip(2)).abs()),avg((lum-lum.flip(1)).abs()),
                    avg((lum[:,:,32:]-lum[:,:,:-32]).abs()),avg((dx.square()-dy.square()))/(avg(edge.square())+.0001)],1)
                dump(file,q=q.cpu().numpy())
            prop.append(np.load(file)['q'])
        q=T(np.concatenate(prop))
        q=(q-q.mean(0))/q.std(0)
        axes=F.normalize(q.T@a,dim=1)
        raw=X@axes.T
        norm=raw[train].std(0)
        feat=raw/norm
        net=nn.Sequential(nn.Linear(12,16),nn.Tanh(),nn.Linear(16,1)).cuda()
        net.register_buffer('axes',axes)
        net.register_buffer('norm',norm)
        dump(run/'target.npz',q=q.cpu().numpy(),alignment=F.cosine_similarity(feat[train],q,dim=0).cpu().numpy())
        fit('concept',net,feat,.012)
    if 'evolution' not in state['done']:
        # Exact normalized gain edits. Mutate the two LayerNorm affine factors
        # along training-only channel contrasts; keep the best discrete counts.
        raw=T(x[:,:1536]).reshape(-1,2,768)
        V=raw[train]
        h=T(w[:1536]).reshape(2,768)
        grad=V*h-10*V.square()*(V*h).sum(2,keepdim=True)
        base=S[train]
        pos=Y.bool()
        neg=~pos
        budget=int((base[neg]>=0).sum())
        z=grad[neg].mean(0)
        directions=[]
        for mask in [pos&(base<0),pos&(base>=0),neg&(base>-.8),pos&(base<-1)]:
            g=grad[mask].mean(0)-z
            directions.append((g/g.std(1,keepdim=True)).clamp(-4,4))
        basis=torch.stack(directions)
        def score(v,c):
            gain=torch.exp(torch.einsum('pae,aed->ped',c,basis).clamp(-1,1))
            # Avoid expanding images by population size.
            dot=torch.einsum('ned,ped->npe',v,gain*h)
            norm=torch.einsum('ned,ped->npe',v.square(),gain.square()).sqrt()
            return (dot/(math.sqrt(10)*norm)).sum(2)-(v*h).sum((1,2))[:,None]
        if state['active']!='evolution':
            state.update(active='evolution',step=0,weights=torch.zeros(8,4,2),optimizer=dict(sigma=.12))
        for i in range(state['step'],65):
            torch.manual_seed(i+778)
            elite=state['weights'].cuda()
            sigma=state['optimizer']['sigma']
            pop=torch.cat([elite,elite.repeat(7,1,1)+sigma*torch.randn(56,4,2,device='cuda')]).clamp(-.6,.6)
            logits=base[:,None]+score(V,pop)
            top=logits[neg].topk(budget+1,dim=0).values
            bias=-top[-2:].mean(0)
            accepted=logits+bias>=0
            fitness=accepted[pos].sum(0)-100*(accepted[neg].sum(0)-budget).clamp_min(0)-.01*pop.square().sum((1,2))
            keep=fitness.topk(8).indices
            state.update(step=i+1,weights=pop[keep].cpu(),optimizer=dict(sigma=sigma*.955),bias=bias[keep].cpu(),basis=basis.cpu())
            if (i+1)%5==0:save()
        ck=load()
        torch.testing.assert_close(ck['weights'],state['weights'])
        d=score(raw[ev],ck['weights'][:1].cuda()).flatten()+ck['bias'][0].item()
        dump(run/'evolution.npz',d=d.cpu().numpy(),bias=ck['bias'][0].numpy())
        finish('evolution')
if __name__=='__main__':light()
