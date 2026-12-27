"""Expected extra squared gradient from sampling latent component IDs.
Only the final numeric affine head; conditional on sampled programs."""
from grammar_variance import *
stats=[]
with torch.no_grad():
    for i in range(N):
        lp,h,features,c=replay(i)
        h=h[features[:,3].astype(bool)]
        if not len(h):
            stats.append([0.,0.,0]);continue
        u=torch.tensor([x for token,x,r in traces[i] if token==2],device='cuda')[:,None]
        with torch.autocast('cuda',dtype=torch.bfloat16):
            z=model.readout(h)
        z=z.double()
        w,m,s=logmix(z)
        t=(u-m)/s
        a=(-m/s).sigmoid();b=((1-m)/s).sigmoid()
        logjoint=w.log()+F.logsigmoid(t)+F.logsigmoid(-t)-s.log()-(b-a).log()
        post=logjoint.softmax(1)
        # For each component, differentiate its log joint with the observed scalar.
        with torch.enable_grad():
            z=z.float().requires_grad_()
            w,m,s=logmix(z)
            t=(u-m)/s
            a=(-m/s).sigmoid();b=((1-m)/s).sigmoid()
            l=w.log()+F.logsigmoid(t)+F.logsigmoid(-t)-s.log()-(b-a).log()
            deriv=torch.stack([torch.autograd.grad(l[:,k].sum(),z,retain_graph=True)[0] for k in range(8)],1)
            marginal=torch.autograd.grad(numeric_log('mixture',z,u.flatten()).sum(),z)[0]
        torch.testing.assert_close((post[:,:,None]*deriv).sum(1),marginal,atol=.0001,rtol=.0001)
        h=torch.cat([h,h.new_ones(len(h),1)],1)
        signal=(marginal.T@h).square().sum()
        extra=((deriv-marginal[:,None]).square().sum(2)*post*h.square().sum(1)[:,None]).sum()
        stats.append([signal.item(),extra.item(),len(h)])
np.save(d/'mixture.npy',stats)
print('numeric actions',sum(x[2] for x in stats))
