set -eu
until test -f fits/base-True.npz && test -f blind.ready;do sleep 5;done
export PYTHONPATH=..
python -u - <<'PY'
from pathlib import Path
import numpy as np,torch
from torch.nn.functional import normalize
torch.set_num_threads(2)
rows=[]
for i,f in enumerate(map(Path,['grammar_bench','grammar_active','grammar_active2','grammar_active3'])):
    lab=np.load(f/('labels.npz' if i else 'split.npz'))
    tr=lab['source']!='test' if i else lab['fold']!=0
    rows.append(np.concatenate([np.load(f/f'{j//256:03}.npz')['di'] for j in range(0,len(tr),256)])[tr])
np.save('di-center.npy',normalize(torch.from_numpy(np.concatenate(rows)),dim=1).mean(0).numpy())
PY
python -u balanced_blind.py
