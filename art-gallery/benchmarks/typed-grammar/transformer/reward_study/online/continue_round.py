"""Prepare the reward head, calibration and Endymion training script for later rounds."""
import sys
from pathlib import Path
import numpy as np

number = int(sys.argv[1])
start = {2: 25, 3: 75, 4: 125, 5: 175, 6: 225, 7: 275, 8: 525, 9: 775}[number]
base = Path(__file__).parent
dest = base / f'round{number}'
dest.mkdir(exist_ok=True)
source = 'feedback' if number>=9 else f'round{min(number-1,6)}'
weight = np.load(base / source / 'head.npz')['weight']
files = sorted((base.parent / 'models163/tips163').glob('*.npz'))[:10]
x = np.concatenate([np.load(f)['x'] for f in files])[:5000]
assert len(x) == 5000
np.save(dest / 'cal.npy', x / np.linalg.norm(x,axis=1,keepdims=True) @ weight)
np.savez(dest / 'head.npz',weight=weight)
code = (base / 'round.py').read_text()
# A new seed avoids repeating the evaluation batches. Within-round resumes restore RNG.
for old,new in [
    ('limit=25', f'limit={start+(250 if number>=7 else 50)}'),
    ('start=0', f"start={start}\n        assert (out/'restart.pt').exists()"),
    ("torch.cuda.set_rng_state(state['rng'])", f"torch.manual_seed({612700+number}) if start=={start} else torch.cuda.set_rng_state(state['rng'])"),
    ('==start\n', f'==start-{start}\n'),
    ('12000000+step', f'{(11+number)*1000000}+step'),
    ('[0,10,20]', f'range({start},{start+250},50)' if number>=7 else f'[{start},{start+25},{start+49}]'),
]:
    assert code.count(old)==1
    code=code.replace(old,new)
if number>=7:
    # Record embeddings every batch for style tracking. Render previews every 50 steps.
    begin=code.index('            if step in range(')
    end=code.index('            m=dict(batch=',begin)
    block=code[begin:end].splitlines()[1:]
    code=code[:begin]+''.join(line[4:]+'\n' for line in block).replace(
        'else 12',f'else (12 if step in range({start},{start+250},50) else 0)')+code[end:]
(dest/'round.py').write_text(code)
