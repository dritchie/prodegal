"""Additional fixed-budget ablations after grammar_active_fit."""
from pathlib import Path
import time
while not Path("active1/results.npz").exists():time.sleep(3)
from grammar_active_fit import *
ablation={}
for k,ix in groups.items():
    ablation['without_'+k]=predict(fit(np.r_[tr,np.setdiff1d(allnew,ix)]))
    ablation['budget_'+k]=np.stack([predict(fit(np.r_[tr,np.random.default_rng(seed+80).choice(ix,400,replace=False)])) for seed in range(12 if len(ix)>400 else 1)])
save(d/'ablate.npz',**ablation)
