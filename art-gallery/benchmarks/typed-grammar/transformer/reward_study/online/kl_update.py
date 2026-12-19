"""RLOO for E[reward - beta * mean conditional KL along a sampled path]."""
import torch
from torch.nn import functional as F
from rloo import groups,replay,LR

BETA=2.

def terms(model,reference,vocab,seqs):
    tokens,legal=replay(vocab,seqs)
    keep=tokens[:,1:]!=0
    def distribution(net):
        with torch.autocast('cuda',dtype=torch.bfloat16):
            scores=net(tokens[:,:-1])[keep].float()
        return F.log_softmax(scores.masked_fill(~legal,-torch.inf),dim=-1)
    with torch.no_grad():
        ref=distribution(reference)
    logp=distribution(model)
    chosen=logp.gather(1,tokens[:,1:][keep].unsqueeze(1)).flatten()
    kl=(logp.exp()*(logp.masked_fill(~legal,0)-ref.masked_fill(~legal,0))).sum(1)
    def rows(v):
        return v.new_zeros(keep.shape).masked_scatter(keep,v).sum(1)
    return rows(chosen),rows(kl)/keep.sum(1)

def update(model,reference,optimizer,vocab,ids,reward,monitor):
    # First pass measures the whole-program cost without retaining all activations.
    batches=list(groups(ids))
    n=len(ids)
    costs=torch.empty(n,device='cuda')
    lengths=torch.tensor([len(t)-1 for t in ids],device='cuda')
    with torch.no_grad():
        for ix in batches:
            costs[ix]=terms(model,reference,vocab,[ids[i] for i in ix])[1]
        objective=reward.cuda()-BETA*costs
        advantage=(objective-objective.mean())*n/(n-1)
    optimizer.zero_grad(set_to_none=True)
    nll=0.
    for ix in batches:
        ll,kl=terms(model,reference,vocab,[ids[i] for i in ix])
        # Account for both changed prefix probabilities and the explicit KL derivative.
        ((BETA*kl-ll*advantage[ix]).sum()/n).backward()
        nll-=ll.detach().sum().item()
    grad=torch.nn.utils.clip_grad_norm_(model.parameters(),1.,error_if_nonfinite=True)
    assert grad.item()>0
    optimizer.step()
    return dict(grad=grad.item(),nll=nll/lengths.sum().item(),kl=((costs*lengths).sum()/lengths.sum()).item(),
                program_kl=costs.mean().item(),beta=BETA,objective=objective.mean().item())
