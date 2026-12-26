"""Select MLP width/epoch using uniform development images only."""
from grammar_capacity_data import *
x=x.float()
for j in [1,2,3,4,0]:
    tr=np.flatnonzero(train&(f!=j));te=np.flatnonzero(f==j) if j else check['target']
    assert not np.intersect1d(tr,te).size
    c=x[tr].mean(0)
    h=(x[tr]-c)*30
    val=(x[te]-c)*30
    t=torch.from_numpy(y[tr]).cuda().float()
    for width in (32,128):
        path=R/f'mlp{width}-{j}.npz'
        if path.exists():continue
        curves=[]
        for seed in (123,456,789):
            torch.manual_seed(seed)
            net=nn.Sequential(nn.Linear(h.shape[1],width),nn.GELU(),nn.Dropout(.35),nn.Linear(width,1)).cuda()
            net[-1].bias.data.fill_(torch.logit(t.mean()).item())
            opt=torch.optim.AdamW(net.parameters(),lr=.001,weight_decay=.1)
            scores=[]
            for epoch in range(20):
                net.train()
                for ix in torch.randperm(len(t),device='cuda').split(512):
                    loss=F.binary_cross_entropy_with_logits(net(h[ix]).flatten(),t[ix])
                    opt.zero_grad(set_to_none=True)
                    loss.backward()
                    opt.step()
                net.eval()
                with torch.no_grad():scores.append(net(val).flatten().cpu().numpy())
                if not j:torch.save(dict(model=net.state_dict(),center=c),R/f'mlp{width}-{seed}-{epoch}.pt')
            curves.append(scores)
        save(path,s=curves)
        print(j,width,time.ctime())
