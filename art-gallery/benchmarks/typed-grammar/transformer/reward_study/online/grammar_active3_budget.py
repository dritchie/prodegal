"""Same 800-vote budget and source omissions as Round 2."""
from pathlib import Path
import time
while not Path('active3/results.npz').exists():time.sleep(3)
from grammar_active3_fit import *
prior=tr[tr<base]
assert len(prior)==17725
out={}
for k,ix in groups.items():
    out['without_'+k]=predict(fit(np.r_[prior,np.setdiff1d(allnew,ix)]))
for k,ix in [*groups.items(),('targeted',active)]:
    if len(ix)<800:continue
    out[k]=np.stack([predict(fit(np.r_[prior,np.random.default_rng(seed).choice(ix,800,replace=False)])) for seed in range(12)])
    print(k,time.ctime())
save(d/'budget.npz',**out)
