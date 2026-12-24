"""Exercise real replay and loss on a discarded copy, without changing any checkpoints."""
import json,torch
from pathlib import Path
from dpp_update import update,replay,load
from failure_credit import policy_credit
out=Path(__file__).resolve().parent
model,cfg,vocab=load()
model.load_state_dict(torch.load(out/'before-penalty-4495.pt',map_location='cpu',weights_only=True)['model'])
data=json.loads((out/'batch-4494.json').read_text())
valid=[i for i,r in enumerate(data['rows']) if r['stage']=='rendered']
bad=[i for i in range(len(data['rows'])) if i not in valid]
assert bad
adv=policy_credit(data['rows'],valid,[0.]*len(valid))
assert (adv[valid]==0).all() and (adv[bad]==-10).all()
assert policy_credit([{'stage':'rendered'},{'stage':'rendered'}],[0,1],[1.,-2.]).tolist()==[1.,-2.]
i=min(bad,key=lambda i:len(data['ids'][i]))
seq=[data['ids'][i]]
tokens,legal=replay(vocab,seq)
model.eval()
@torch.no_grad()
def likelihood():
    with torch.autocast('cuda',dtype=torch.bfloat16):
        logits=model(tokens[:,:-1])[0].float()
    return torch.log_softmax(logits.masked_fill(~legal,-torch.inf),-1).gather(1,tokens[0,1:,None]).sum().item()
before=likelihood()
update(model,None,torch.optim.SGD(model.parameters(),lr=.05),vocab,seq,adv[[i]],False)
after=likelihood()
print('Failed sequence log probability',before,after,flush=True)
assert after<before
